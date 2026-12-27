// PulseWise Go's part of the menu: the code that shows the chats on a phone. PulseWise Go is a program of its own, and its helper
// on this computer makes the code; where it isn't installed, the menu has no such part.
// Needs: nothing. Gives: PhoneMenu (add).
import AppKit

@MainActor final class PhoneMenu: NSObject, NSMenuDelegate {
    /// Where the helper answers, and the word that shows it is this computer asking.
    private struct Helper { let port: Int; let key: String }
    /// What it answers: the code's rows of 0 and 1, how to scan it, and whether it could be set up for away from home.
    private struct Answer { let rows: [String]; let words: String; let isOnlyHome: Bool }
    private final class Box: @unchecked Sendable { var data: Data? }

    private static let agent = "com.zoke.pulsewisego"
    private static let edge = 4       // the quiet edge a camera needs, in squares of the code
    private static let square = 5.0
    private let folder: URL
    private var helper: Helper?

    /// `chats` is ~/.claude/progress/chats; PulseWise Go keeps its things in ~/.claude/pulsewise-go.
    init(chats: URL) {
        folder = chats.deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("pulsewise-go")
    }

    /// Adds the entry, where PulseWise Go is installed. The code is asked for when the entry opens.
    func add(to menu: NSMenu) {
        helper = kept()
        guard helper != nil else { return }
        let item = menu.addItem(withTitle: "Open PulseWise Go", action: nil, keyEquivalent: "")
        let inside = NSMenu()
        inside.delegate = self
        item.submenu = inside
        menu.addItem(.separator())
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        func add(_ title: String, _ action: Selector?) {
            menu.addItem(withTitle: title, action: action, keyEquivalent: "").target = self
        }
        guard let helper, let code = ask(helper) else {
            add("PulseWise Go isn\u{2019}t running", nil)
            add("Start it", #selector(startHelper))
            return
        }
        // A press on the code opens it large.
        add("", #selector(openPage))
        menu.items.last?.image = Self.picture(code.rows)
        menu.items.last?.setAccessibilityLabel("The code for your phone")
        for line in code.words.split(separator: "\n") { add(String(line), nil) }
        menu.addItem(.separator())
        if code.isOnlyHome { add("Use it away from home\u{2026}", #selector(openAway)) }
        add("Make a new code, and more\u{2026}", #selector(openPage))
    }

    private func kept() -> Helper? {
        var isFolder: ObjCBool = false
        guard FileManager.default.fileExists(atPath: folder.appendingPathComponent("app").path, isDirectory: &isFolder), isFolder.boolValue,
              let data = try? Data(contentsOf: folder.appendingPathComponent("settings.json")),
              let kept = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let port = kept["port"] as? Int, let key = kept["admin"] as? String else { return nil }
        return Helper(port: port, key: key)
    }

    /// The code, or nil when no helper answers. It is on this computer, so the answer is there at once; a second is the most the menu waits.
    private func ask(_ helper: Helper) -> Answer? {
        guard let link = URL(string: "http://127.0.0.1:\(helper.port)/code/state") else { return nil }
        var request = URLRequest(url: link, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 1)
        request.setValue(helper.key, forHTTPHeaderField: "X-Here")
        let box = Box(), isThere = DispatchSemaphore(value: 0)
        let asking = URLSession.shared.dataTask(with: request) { data, answer, _ in
            if (answer as? HTTPURLResponse)?.statusCode == 200 { box.data = data }
            isThere.signal()
        }
        asking.resume()
        guard isThere.wait(timeout: .now() + 1) == .success else { asking.cancel(); return nil }
        guard let data = box.data, let state = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let rows = state["qr"] as? [String], !rows.isEmpty else { return nil }
        return Answer(rows: rows, words: state["words"] as? String ?? "Scan it with your phone\u{2019}s camera.",
                      isOnlyHome: state["canBeAnywhere"] as? Bool == false && state["away"] is [String: Any])
    }

    /// White whatever the menu's colours are: many cameras can't read a light code on dark.
    private static func picture(_ rows: [String]) -> NSImage {
        let side = Double(rows.count + 2 * edge) * square
        return NSImage(size: NSSize(width: side, height: side), flipped: true) { all in
            NSColor.white.setFill(); all.fill()
            NSColor.black.setFill()
            for (y, row) in rows.enumerated() {
                for (x, dot) in row.enumerated() where dot == "1" {
                    NSRect(x: Double(x + edge) * square, y: Double(y + edge) * square, width: square, height: square).fill()
                }
            }
            return true
        }
    }

    private func open(_ more: String) {
        guard let helper, let link = URL(string: "http://127.0.0.1:\(helper.port)/code#\(helper.key)\(more)") else { return }
        NSWorkspace.shared.open(link)
    }
    @objc private func openPage() { open("") }
    @objc private func openAway() { open("&away") }
    @objc private func startHelper() {
        let start = Process()
        start.executableURL = URL(fileURLWithPath: "/bin/launchctl")
        start.arguments = ["kickstart", "gui/\(getuid())/\(Self.agent)"]
        try? start.run()
    }
}
