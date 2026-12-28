// PulseWise Go's code page in a window of the app's own, so no browser opens for it. There is one window: asked for again, it comes
// to the front. What leads away from the page (Tailscale's sign-in above all, which Google refuses inside an app) opens in the browser.
// Needs: nothing. Gives: PhoneWindow (show, isUp, isInside).
import AppKit
import WebKit

@MainActor final class PhoneWindow: NSObject {
    private(set) var window: NSWindow?
    private(set) var web: WKWebView?
    private var port = 0
    private var asked = 0
    /// What a link that leads away goes to: the person's own browser.
    var goOutside: (URL) -> Void = { NSWorkspace.shared.open($0) }

    var isUp: Bool { window?.isVisible == true }

    /// The code page (`more` is "&away" for its set-up for away from home), in front of everything.
    func show(port: Int, key: String, more: String = "") {
        self.port = port
        asked += 1
        // (Another number each time: with only what is after the # changed, the page that is open would stay as it is.)
        guard let link = URL(string: "http://127.0.0.1:\(port)/code?\(asked)#\(key)\(more)") else { return }
        let window = self.window ?? make()
        web?.load(URLRequest(url: link, cachePolicy: .reloadIgnoringLocalCacheData))
        // The app has no Dock icon and is never in front by itself.
        NSApp.activate(ignoringOtherApps: true)
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
    }

    /// The code page itself: everything else is for the browser.
    nonisolated static func isInside(_ link: URL, port: Int) -> Bool {
        link.absoluteString == "about:blank" || link.scheme == "http" && link.host == "127.0.0.1" && link.port == port
    }

    private func make() -> NSWindow {
        // The page's own colours, so nothing flashes before it is drawn.
        let paper = NSColor(name: nil) { look in
            look.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? NSColor(srgbRed: 0x0E / 255, green: 0x0F / 255, blue: 0x11 / 255, alpha: 1)
                : NSColor(srgbRed: 0xF3 / 255, green: 0xF4 / 255, blue: 0xF6 / 255, alpha: 1)
        }
        let how = WKWebViewConfiguration()
        how.websiteDataStore = .nonPersistent()   // (the page's address holds a key: none of it stays on the disk)
        let web = WKWebView(frame: .zero, configuration: how)
        web.navigationDelegate = self
        // (No underPageBackgroundColor: it keeps the look of the moment it is set, a black line by the scroll bar once the Mac turns light.)
        web.alphaValue = 0
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 920, height: 860), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "PulseWise Go"
        window.isReleasedWhenClosed = false
        window.titlebarAppearsTransparent = true
        window.backgroundColor = paper
        window.contentMinSize = NSSize(width: 420, height: 480)
        window.collectionBehavior = [.moveToActiveSpace]
        window.contentView = web
        window.initialFirstResponder = web
        window.delegate = self
        window.center()
        window.setFrameAutosaveName("PulseWise Go")
        self.window = window; self.web = web
        if NSApp.mainMenu == nil { NSApp.mainMenu = Self.keys() }
        return window
    }

    /// Without a menu of its own the app would know none of the usual keys, not even to copy or to close the window.
    private static func keys() -> NSMenu {
        let all = NSMenu()
        func part(_ title: String, _ items: [(String, Selector, String)]) {
            let menu = NSMenu(title: title), item = all.addItem(withTitle: title, action: nil, keyEquivalent: "")
            for (name, does, key) in items { menu.addItem(withTitle: name, action: does, keyEquivalent: key) }
            item.submenu = menu
        }
        part("PulseWise Live", [("Close Window", #selector(NSWindow.performClose(_:)), "w"), ("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m")])
        part("Edit", [("Undo", Selector(("undo:")), "z"), ("Redo", Selector(("redo:")), "Z"), ("Cut", #selector(NSText.cut(_:)), "x"),
                      ("Copy", #selector(NSText.copy(_:)), "c"), ("Paste", #selector(NSText.paste(_:)), "v"), ("Select All", #selector(NSText.selectAll(_:)), "a")])
        return all
    }
}

extension PhoneWindow: WKNavigationDelegate {
    // (Also asked for a link that wants a new window, before there would be one.)
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let link = navigationAction.request.url else { return .cancel }
        if Self.isInside(link, port: port) { return navigationAction.targetFrame == nil ? .cancel : .allow }
        if link.scheme == "https" { goOutside(link) }
        return .cancel
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { webView.alphaValue = 1 }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        // (Asked for again before the page had come: the newer one goes on.)
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        window?.close()
        let say = NSAlert()
        say.messageText = "PulseWise Go isn\u{2019}t answering"
        say.informativeText = "Open it again from the menu of PulseWise Live."
        say.runModal()
    }
}

extension PhoneWindow: NSWindowDelegate {
    /// The page goes with its window: it would go on asking for news otherwise.
    func windowWillClose(_ note: Notification) {
        web?.navigationDelegate = nil
        web?.stopLoading()
        window?.contentView = nil
        window?.delegate = nil
        window = nil; web = nil
    }
}
