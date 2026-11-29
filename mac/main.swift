// Pouvoir pour Mac : une petite application qui embarque le jeu (le dossier dist) et l'affiche dans une fenêtre.
// Un mini serveur web local (port fixe) sert les fichiers : les sauvegardes restent sur le Mac et le jeu marche hors ligne.
// Il peut aussi servir le jeu à un iPad sur le même réseau, pour jouer à deux sans internet.
import Cocoa
import WebKit
import Network
import CryptoKit

// Le nom et le port viennent de l'Info.plist : la même source construit « Pouvoir » (ton appli) et
// « Pouvoir Final » (la version en cours d'amélioration), qui tournent côte à côte avec des sauvegardes séparées.
let APP_NAME = (Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String) ?? "Pouvoir"
let PORT: UInt16 = UInt16((Bundle.main.object(forInfoDictionaryKey: "PouvoirPort") as? String) ?? "") ?? 47615

// ---------- le mini serveur web local ----------
// Il sert le jeu à cette fenêtre, et aussi à un iPad sur le même réseau (Wi-Fi ou partage de connexion d'un
// téléphone, même sans internet) : l'iPad ouvre Safari à l'adresse du Mac et reçoit exactement la même version.
// Il relaie aussi les messages entre les deux joueurs (WebSocket sur /ws), comme le serveur `npm run local`.
final class LocalServer {
    let root: URL
    var listener: NWListener?
    let q = DispatchQueue(label: "pouvoir.relay")
    /** les salons : un code → l'hôte et l'invité */
    var rooms: [String: [String: WSPeer]] = [:]
    init(root: URL) { self.root = root }

    func start() throws {
        let params = NWParameters.tcp
        params.acceptLocalOnly = false
        params.allowLocalEndpointReuse = true
        let l = try NWListener(using: params, on: NWEndpoint.Port(rawValue: PORT)!)
        l.newConnectionHandler = { [weak self] c in self?.handle(c) }
        l.start(queue: .global(qos: .userInitiated))
        listener = l
    }

    /** On lit la requête jusqu'à la fin des en-têtes. */
    private func handle(_ c: NWConnection, buffer: Data = Data()) {
        if buffer.isEmpty { c.start(queue: .global(qos: .userInitiated)) }
        c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, done, err in
            guard let self = self else { return }
            var buf = buffer
            if let data = data { buf.append(data) }
            if let r = buf.range(of: Data("\r\n\r\n".utf8)) {
                let head = String(data: buf[..<r.lowerBound], encoding: .utf8) ?? ""
                let rest = Data(buf[r.upperBound...])
                self.route(c, head: head, rest: rest)
            } else if done || err != nil || buf.count > 1_000_000 {
                c.cancel()
            } else {
                self.handle(c, buffer: buf)
            }
        }
    }

    private func route(_ c: NWConnection, head: String, rest: Data) {
        let lines = head.components(separatedBy: "\r\n")
        let parts = (lines.first ?? "").split(separator: " ")
        let target = parts.count > 1 ? String(parts[1]) : "/"
        var path = target
        var query: [String: String] = [:]
        if let qi = target.firstIndex(of: "?") {
            path = String(target[..<qi])
            for kv in target[target.index(after: qi)...].split(separator: "&") {
                let p = kv.split(separator: "=", maxSplits: 1).map { String($0).removingPercentEncoding ?? String($0) }
                if p.count == 2 { query[p[0]] = p[1] }
            }
        }
        var headers: [String: String] = [:]
        for l in lines.dropFirst() { if let i = l.firstIndex(of: ":") { headers[l[..<i].lowercased()] = l[l.index(after: i)...].trimmingCharacters(in: .whitespaces) } }
        if path == "/ws", headers["upgrade"]?.lowercased() == "websocket", let key = headers["sec-websocket-key"] {
            return upgrade(c, key: key, query: query, protocols: headers["sec-websocket-protocol"], rest: rest)
        }
        if path == "/__pouvoir_local" { return reply(c, "200 OK", "text/plain", Data("pouvoir-local".utf8)) }
        if path == "/__pouvoir_ips" {
            let json = "[" + Self.ips().map { "\"\($0)\"" }.joined(separator: ",") + "]"
            return reply(c, "200 OK", "application/json", Data(json.utf8))
        }
        path = path.removingPercentEncoding ?? path
        if path.hasSuffix("/") { path += "index.html" }
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        if file.path.hasPrefix(root.standardizedFileURL.path), let d = try? Data(contentsOf: file) {
            reply(c, "200 OK", Self.mime(file.pathExtension), d)
        } else {
            reply(c, "404 Not Found", "text/plain", Data("introuvable".utf8))
        }
    }

    private func reply(_ c: NWConnection, _ status: String, _ type: String, _ body: Data) {
        let head = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n"
        var out = Data(head.utf8)
        out.append(body)
        c.send(content: out, completion: .contentProcessed { _ in c.cancel() })
    }

    /** Les adresses du Mac sur le réseau local (ce qu'il faut taper sur l'iPad). */
    static func ips() -> [String] {
        var out: [String] = []
        var ifaddr: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&ifaddr) == 0, let first = ifaddr else { return out }
        defer { freeifaddrs(ifaddr) }
        for p in sequence(first: first, next: { $0.pointee.ifa_next }) {
            let a = p.pointee
            guard let sa = a.ifa_addr, sa.pointee.sa_family == UInt8(AF_INET), (a.ifa_flags & UInt32(IFF_LOOPBACK)) == 0, (a.ifa_flags & UInt32(IFF_UP)) != 0 else { continue }
            var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            if getnameinfo(sa, socklen_t(sa.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 {
                let ip = String(cString: host)
                if !ip.hasPrefix("169.254.") && !out.contains(ip) { out.append(ip) }
            }
        }
        return out
    }

    // ----- le relais WebSocket entre les deux joueurs -----
    private func upgrade(_ c: NWConnection, key: String, query: [String: String], protocols: String?, rest: Data) {
        let accept = Data(Insecure.SHA1.hash(data: Data((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").utf8))).base64EncodedString()
        var head = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: \(accept)\r\n"
        if let p = protocols?.split(separator: ",").first { head += "Sec-WebSocket-Protocol: \(p.trimmingCharacters(in: .whitespaces))\r\n" }
        head += "\r\n"
        let code = (query["room"] ?? "").uppercased()
        let asked = query["role"] ?? "client"
        c.send(content: Data(head.utf8), completion: .contentProcessed { _ in })
        q.async {
            var room = self.rooms[code] ?? [:]
            // « auto » : le premier arrivé ouvre le salon, le second le rejoint
            let role = asked == "auto" ? (room["host"] == nil ? "host" : "client") : (asked == "host" ? "host" : "client")
            let peer = WSPeer(conn: c, code: code, role: role, server: self)
            room[role]?.close()
            room[role] = peer
            self.rooms[code] = room
            if asked == "auto" { peer.sendJSON("{\"__relay\":\"role\",\"role\":\"\(role)\"}") }
            if room["host"] != nil && room["client"] != nil {
                room["host"]?.sendJSON("{\"__relay\":\"peer-open\"}")
                room["client"]?.sendJSON("{\"__relay\":\"peer-open\"}")
            }
            peer.feed(rest)
            peer.read()
        }
    }

    func forward(_ from: WSPeer, opcode: UInt8, payload: Data) {
        q.async {
            let other = self.rooms[from.code]?[from.role == "host" ? "client" : "host"]
            other?.send(opcode: opcode, payload: payload)
        }
    }

    func gone(_ p: WSPeer) {
        q.async {
            guard var room = self.rooms[p.code], room[p.role] === p else { return }
            room[p.role] = nil
            room[p.role == "host" ? "client" : "host"]?.sendJSON("{\"__relay\":\"peer-closed\"}")
            self.rooms[p.code] = room.isEmpty ? nil : room
        }
    }

    static func mime(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "webmanifest": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "woff2": return "font/woff2"
        case "wasm": return "application/wasm"
        default: return "application/octet-stream"
        }
    }
}

/** Un joueur connecté au relais : on découpe les trames WebSocket et on les fait suivre à l'autre. */
final class WSPeer {
    let conn: NWConnection
    let code: String
    let role: String
    weak var server: LocalServer?
    private var buf = Data()
    private var frag = Data()
    private var fragOp: UInt8 = 2
    private var closed = false
    init(conn: NWConnection, code: String, role: String, server: LocalServer) {
        self.conn = conn; self.code = code; self.role = role; self.server = server
    }
    func read() {
        conn.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { [weak self] data, _, done, err in
            guard let self = self else { return }
            if let d = data, !d.isEmpty { self.feed(d) }
            if done || err != nil { self.close() } else if !self.closed { self.read() }
        }
    }
    func feed(_ d: Data) {
        buf.append(d)
        while true {
            let b = [UInt8](buf.prefix(14))
            guard b.count >= 2 else { return }
            let fin = b[0] & 0x80 != 0
            let op = b[0] & 0x0F
            let masked = b[1] & 0x80 != 0
            var len = Int(b[1] & 0x7F)
            var off = 2
            if len == 126 { guard b.count >= 4 else { return }; len = Int(b[2]) << 8 | Int(b[3]); off = 4 }
            else if len == 127 { guard b.count >= 10 else { return }; len = 0; for i in 2..<10 { len = len << 8 | Int(b[i]) }; off = 10 }
            let maskLen = masked ? 4 : 0
            guard buf.count >= off + maskLen + len else { return }
            let start = buf.startIndex
            let mask = masked ? [UInt8](buf[(start + off)..<(start + off + 4)]) : []
            var payload = [UInt8](buf[(start + off + maskLen)..<(start + off + maskLen + len)])
            if masked { for i in 0..<payload.count { payload[i] ^= mask[i % 4] } }
            buf = Data(buf[(start + off + maskLen + len)...])
            switch op {
            case 0x8: close(); return
            case 0x9: send(opcode: 0xA, payload: Data(payload))
            case 0xA: break
            case 0x0:
                frag.append(contentsOf: payload)
                if fin { server?.forward(self, opcode: fragOp, payload: frag); frag = Data() }
            default:
                if fin { server?.forward(self, opcode: op, payload: Data(payload)) } else { fragOp = op; frag = Data(payload) }
            }
        }
    }
    func send(opcode: UInt8, payload: Data) {
        if closed { return }
        var h: [UInt8] = [0x80 | opcode]
        let n = payload.count
        if n < 126 { h.append(UInt8(n)) }
        else if n < 65536 { h += [126, UInt8(n >> 8), UInt8(n & 0xFF)] }
        else { h.append(127); for i in (0..<8).reversed() { h.append(UInt8((n >> (i * 8)) & 0xFF)) } }
        var out = Data(h)
        out.append(payload)
        conn.send(content: out, completion: .contentProcessed { _ in })
    }
    /** Les messages du relais ont le même format que ceux du jeu : un octet 0 puis le JSON. */
    func sendJSON(_ json: String) {
        var d = Data([0])
        d.append(Data(json.utf8))
        send(opcode: 0x2, payload: d)
    }
    func close() {
        if closed { return }
        closed = true
        conn.cancel()
        server?.gone(self)
    }
}

// ---------- la fenêtre du jeu ----------
final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var web: WKWebView!
    var server: LocalServer!
    var popups: [NSWindow] = []

    func applicationDidFinishLaunching(_ n: Notification) {
        let dist = Bundle.main.resourceURL!.appendingPathComponent("dist")
        server = LocalServer(root: dist)
        do { try server.start() } catch {
            let a = NSAlert(); a.messageText = "Impossible de démarrer \(APP_NAME)"; a.informativeText = "Le port \(PORT) est déjà utilisé. Ferme l'autre fenêtre de \(APP_NAME) et relance."; a.runModal()
            NSApp.terminate(nil)
        }
        buildMenu()
        let conf = makeConfig()
        web = WKWebView(frame: .zero, configuration: conf)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = false
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        window.title = APP_NAME
        window.titlebarAppearsTransparent = true
        window.backgroundColor = NSColor(red: 0.03, green: 0.05, blue: 0.09, alpha: 1)
        window.collectionBehavior = [.fullScreenPrimary]
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("PouvoirMain")
        window.makeKeyAndOrderFront(nil)
        // le serveur démarre en une fraction de seconde
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
            self.web.load(URLRequest(url: URL(string: "http://127.0.0.1:\(PORT)/")!))
        }
        NSApp.activate(ignoringOtherApps: true)
    }

    func makeConfig() -> WKWebViewConfiguration {
        let conf = WKWebViewConfiguration()
        conf.websiteDataStore = .default()
        conf.preferences.javaScriptCanOpenWindowsAutomatically = true
        let uc = WKUserContentController()
        // window.print() ouvre la fenêtre d'impression du Mac (pour enregistrer le livre de ta vie en PDF)
        uc.addUserScript(WKUserScript(source: "window.print = function(){ window.webkit.messageHandlers.print.postMessage(null); };", injectionTime: .atDocumentStart, forMainFrameOnly: false))
        uc.add(self, name: "print")
        // la roue crantée du jeu : « Quitter le jeu » ferme l'application (après la sauvegarde)
        uc.add(self, name: "quit")
        conf.userContentController = uc
        return conf
    }

    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "print", let w = message.webView { printWeb(w) }
        if message.name == "quit" { NSApp.terminate(nil) }
    }
    func printWeb(_ w: WKWebView) {
        let info = NSPrintInfo.shared
        info.topMargin = 30; info.bottomMargin = 30; info.leftMargin = 30; info.rightMargin = 30
        let op = w.printOperation(with: info)
        op.view?.frame = w.bounds
        if let win = w.window { op.runModal(for: win, delegate: nil, didRun: nil, contextInfo: nil) } else { op.run() }
    }
    @objc func printKey(_ s: Any?) {
        if let w = NSApp.keyWindow?.contentView as? WKWebView { printWeb(w) }
    }

    // les fenêtres ouvertes par le jeu (le livre de ta vie)
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        let w = WKWebView(frame: .zero, configuration: configuration)
        w.uiDelegate = self
        w.navigationDelegate = self
        let win = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 820, height: 900), styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
        win.title = APP_NAME
        win.contentView = w
        win.center()
        win.isReleasedWhenClosed = false
        win.makeKeyAndOrderFront(nil)
        popups.append(win)
        return w
    }
    func webViewDidClose(_ webView: WKWebView) { webView.window?.close() }

    // importer une sauvegarde ou un pack d'actualité
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let p = NSOpenPanel()
        p.allowsMultipleSelection = parameters.allowsMultipleSelection
        p.canChooseDirectories = false
        p.begin { r in completionHandler(r == .OK ? p.urls : nil) }
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert(); a.messageText = message; a.runModal(); completionHandler()
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = message; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Annuler"); completionHandler(a.runModal() == .alertFirstButtonReturn)
    }

    // exporter une sauvegarde ou une image : on télécharge dans le dossier Téléchargements
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if navigationAction.shouldPerformDownload { decisionHandler(.download); return }
        if let u = navigationAction.request.url, let h = u.host, h != "127.0.0.1", navigationAction.navigationType == .linkActivated, u.scheme?.hasPrefix("http") == true {
            NSWorkspace.shared.open(u); decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(navigationResponse.canShowMIMEType ? .allow : .download)
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let dir = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first!
        var url = dir.appendingPathComponent(suggestedFilename)
        var i = 1
        while FileManager.default.fileExists(atPath: url.path) {
            let base = (suggestedFilename as NSString).deletingPathExtension
            let ext = (suggestedFilename as NSString).pathExtension
            url = dir.appendingPathComponent("\(base) (\(i)).\(ext)"); i += 1
        }
        completionHandler(url)
    }
    func downloadDidFinish(_ download: WKDownload) {
        NSSound(named: "Glass")?.play()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    // ⌘Q, fermer la fenêtre ou une mise à jour : on sauvegarde la partie avant de quitter, pour ne rien perdre
    var savedBeforeQuit = false
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard let web = web, !savedBeforeQuit else { return .terminateNow }
        savedBeforeQuit = true
        web.evaluateJavaScript("window.pouvoirSaveNow ? window.pouvoirSaveNow() : 0") { _, _ in }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { NSApp.reply(toApplicationShouldTerminate: true) }
        return .terminateLater
    }

    func buildMenu() {
        let main = NSMenu()
        let appItem = NSMenuItem(); main.addItem(appItem)
        let app = NSMenu()
        app.addItem(withTitle: "À propos de \(APP_NAME)", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "Masquer \(APP_NAME)", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(.separator())
        app.addItem(withTitle: "Quitter \(APP_NAME)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = app
        let fileItem = NSMenuItem(); main.addItem(fileItem)
        let file = NSMenu(title: "Fichier")
        file.addItem(withTitle: "Imprimer…", action: #selector(printKey(_:)), keyEquivalent: "p")
        file.addItem(withTitle: "Fermer la fenêtre", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        fileItem.submenu = file
        let editItem = NSMenuItem(); main.addItem(editItem)
        let edit = NSMenu(title: "Édition")
        edit.addItem(withTitle: "Annuler", action: Selector(("undo:")), keyEquivalent: "z")
        edit.addItem(withTitle: "Rétablir", action: Selector(("redo:")), keyEquivalent: "Z")
        edit.addItem(.separator())
        edit.addItem(withTitle: "Couper", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copier", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Coller", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Tout sélectionner", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit
        let viewItem = NSMenuItem(); main.addItem(viewItem)
        let view = NSMenu(title: "Présentation")
        view.addItem(withTitle: "Plein écran", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f").keyEquivalentModifierMask = [.command, .control]
        view.addItem(withTitle: "Recharger", action: #selector(reload(_:)), keyEquivalent: "r")
        viewItem.submenu = view
        let winItem = NSMenuItem(); main.addItem(winItem)
        let win = NSMenu(title: "Fenêtre")
        win.addItem(withTitle: "Réduire", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        winItem.submenu = win
        NSApp.mainMenu = main
    }
    @objc func reload(_ s: Any?) { web.reload() }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
