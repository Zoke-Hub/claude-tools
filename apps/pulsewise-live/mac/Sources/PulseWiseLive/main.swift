// PulseWise Live, by Zoke: PulseWise's progress as a live pill at the top of the Mac's screen. This file starts it, closes it
// when the Claude app is quit, and holds its menu (the menu bar icon, or a right-click on the pill).
// Needs: every other file. Gives: the app itself.
import AppKit
import Combine
import SwiftUI
import ServiceManagement

@MainActor final class AppDelegate: NSObject, NSApplicationDelegate {
    private var store: ChatStore!
    private var pills: [PillPanel] = []
    private var isShown = true { didSet { pills.forEach { $0.isEnabled = isShown } } }
    private var item: NSStatusItem!
    private var phone: PhoneMenu!
    private let shownKey = "showPill"
    private var isPageAsked = false
    private var folder: URL!
    private let claude = ClaudeRun()
    private var watching: AnyCancellable?

    func applicationDidFinishLaunching(_ note: Notification) {
        let args = CommandLine.arguments
        folder = args.firstIndex(of: "--chats").flatMap { args.indices.contains($0 + 1) ? URL(fileURLWithPath: args[$0 + 1]) : nil }
            ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".claude/progress/chats")
        // (The check of the pill has nothing to do with the Claude app that runs meanwhile.)
        if !Check.isOn {
            guard Comeback.isWelcome(chats: folder, claude: claude.started) || isPageAsked else { return NSApp.terminate(nil) }
            watching = Timer.publish(every: 1, on: .main, in: .common).autoconnect().sink { [weak self] _ in
                MainActor.assumeIsolated { if self?.claude.hasEnded() == true { NSApp.terminate(nil) } }
            }
        }
        UserDefaults.standard.register(defaults: [shownKey: true])
        store = ChatStore(folder: folder)
        phone = PhoneMenu(chats: folder)
        if !Check.isOn { phone.startHelper() }
        if isPageAsked { phone.openPage() }
        pills = [.desktops, .fullScreen].map { PillPanel(store: store, home: $0) { [weak self] in self?.makeMenu() ?? NSMenu() } }
        isShown = UserDefaults.standard.bool(forKey: shownKey)
        if Check.isOn {
            Task { await Check.run(notes: folder.deletingLastPathComponent().appendingPathComponent("nudges"), chats: store.chats); fflush(stdout); quit() }
        }
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        let icon = NSImage(size: NSSize(width: 18, height: 18), flipped: true) { r in
            guard let c = NSGraphicsContext.current?.cgContext else { return false }
            c.addPath(PulseMark().path(in: r.insetBy(dx: 1, dy: 1)).cgPath)
            c.setLineWidth(1.7); c.setLineCap(.round); c.setLineJoin(.round); c.strokePath()
            return true
        }
        icon.isTemplate = true
        item.button?.image = icon
        item.button?.setAccessibilityLabel("PulseWise Live")
        let menu = NSMenu()
        menu.delegate = self
        item.menu = menu
    }

    /// pulsewiselive://code, which PulseWise Go opens from Applications: its code page, in this app's window. (It can come before the app is up.)
    func application(_ application: NSApplication, open urls: [URL]) {
        guard urls.contains(where: { $0.scheme == "pulsewiselive" && $0.host == "code" }) else { return }
        if phone == nil { isPageAsked = true } else { phone.openPage() }
    }

    private func makeMenu() -> NSMenu { let m = NSMenu(); fill(m); return m }

    private func fill(_ menu: NSMenu) {
        menu.removeAllItems()
        func add(_ title: String, _ action: Selector, on: Bool = false) {
            let i = menu.addItem(withTitle: title, action: action, keyEquivalent: "")
            i.target = self
            i.state = on ? .on : .off
        }
        if store.chats.isEmpty { menu.addItem(withTitle: "No chat is working", action: nil, keyEquivalent: "") }
        for chat in store.chats {
            add("\(chat.name): \(chat.figure)\(chat.rest(store.now))", #selector(openItem(_:)))
            menu.items.last?.representedObject = chat.session
        }
        menu.addItem(.separator())
        phone.add(to: menu)
        add("Show the pill", #selector(togglePill), on: isShown)
        add("Open at login", #selector(toggleLogin), on: SMAppService.mainApp.status == .enabled)
        menu.addItem(.separator())
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String
        menu.addItem(withTitle: "PulseWise Live\(version.map { " " + $0 } ?? ""), by Zoke", action: nil, keyEquivalent: "")
        add("Quit PulseWise Live", #selector(quitByPerson))
    }

    @objc private func openItem(_ sender: NSMenuItem) {
        if let chat = store.chats.first(where: { $0.session == sender.representedObject as? String }) { openChat(chat) }
    }
    @objc private func togglePill() {
        isShown.toggle()
        UserDefaults.standard.set(isShown, forKey: shownKey)
    }
    @objc private func toggleLogin() {
        do {
            if SMAppService.mainApp.status == .enabled { try SMAppService.mainApp.unregister() } else { try SMAppService.mainApp.register() }
        } catch {
            NSApp.activate(ignoringOtherApps: true)
            NSAlert(error: error).runModal()
        }
    }
    private func quit() { NSApp.terminate(nil) }
    /// No pulse brings it back until Claude has been restarted.
    @objc private func quitByPerson() {
        Comeback.quit(chats: folder, claude: claude.started)
        quit()
    }
}

extension AppDelegate: NSMenuDelegate {
    func menuNeedsUpdate(_ menu: NSMenu) { fill(menu) }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    let delegate = AppDelegate()
    app.delegate = delegate
    app.setActivationPolicy(.accessory)
    withExtendedLifetime(delegate) { app.run() }
}
