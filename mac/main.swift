// Pouvoir pour Mac : une petite application qui embarque le jeu (le dossier dist) et l'affiche dans une fenêtre.
// Un mini serveur web local (127.0.0.1, port fixe) sert les fichiers : les sauvegardes restent sur le Mac et le jeu marche hors ligne.
import Cocoa
import WebKit
import Network

// Le nom et le port viennent de l'Info.plist : la même source construit « Pouvoir » (ton appli) et
// « Pouvoir Final » (la version en cours d'amélioration), qui tournent côte à côte avec des sauvegardes séparées.
let APP_NAME = (Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String) ?? "Pouvoir"
let PORT: UInt16 = UInt16((Bundle.main.object(forInfoDictionaryKey: "PouvoirPort") as? String) ?? "") ?? 47615

// ---------- le mini serveur web local ----------
final class LocalServer {
    let root: URL
    var listener: NWListener?
    init(root: URL) { self.root = root }

    func start() throws {
        let params = NWParameters.tcp
        params.acceptLocalOnly = true
        params.allowLocalEndpointReuse = true
        let l = try NWListener(using: params, on: NWEndpoint.Port(rawValue: PORT)!)
        l.newConnectionHandler = { [weak self] c in self?.handle(c) }
        l.start(queue: .global(qos: .userInitiated))
        listener = l
    }

    private func handle(_ c: NWConnection) {
        c.start(queue: .global(qos: .userInitiated))
        c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, _, _ in
            guard let self = self, let data = data, let req = String(data: data, encoding: .utf8) else { c.cancel(); return }
            let first = req.split(separator: "\r\n").first ?? ""
            let parts = first.split(separator: " ")
            var path = parts.count > 1 ? String(parts[1]) : "/"
            if let q = path.firstIndex(of: "?") { path = String(path[..<q]) }
            path = path.removingPercentEncoding ?? path
            if path.hasSuffix("/") { path += "index.html" }
            let file = self.root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
            var status = "200 OK"
            var body = Data()
            if file.path.hasPrefix(self.root.standardizedFileURL.path), let d = try? Data(contentsOf: file) { body = d } else { status = "404 Not Found"; body = Data("introuvable".utf8) }
            let head = "HTTP/1.1 \(status)\r\nContent-Type: \(Self.mime(file.pathExtension))\r\nContent-Length: \(body.count)\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n"
            var out = Data(head.utf8)
            out.append(body)
            c.send(content: out, completion: .contentProcessed { _ in c.cancel() })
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
