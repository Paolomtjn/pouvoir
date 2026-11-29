// Ajoute un bandeau (« LABO » par défaut) en bas de l'icône, pour distinguer la copie de travail.
//   swift mac/badge.swift entree.png sortie.png [TEXTE]
import AppKit
let args = CommandLine.arguments
guard args.count >= 3, let src = NSImage(contentsOfFile: args[1]) else { exit(1) }
let side = 1024
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
NSGraphicsContext.current?.imageInterpolation = .high
let r = NSRect(x: 0, y: 0, width: side, height: side)
src.draw(in: r)
// bandeau rouge en bas
let band = NSRect(x: 0, y: 70, width: side, height: 210)
NSColor(red: 0.84, green: 0.16, blue: 0.2, alpha: 0.96).setFill()
NSBezierPath(rect: band).fill()
let style = NSMutableParagraphStyle()
style.alignment = .center
let attrs: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 150, weight: .heavy), .foregroundColor: NSColor.white, .paragraphStyle: style, .kern: 18]
NSAttributedString(string: args.count > 3 ? args[3] : "LABO", attributes: attrs).draw(in: NSRect(x: 0, y: 92, width: side, height: 180))
NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: args[2]))
