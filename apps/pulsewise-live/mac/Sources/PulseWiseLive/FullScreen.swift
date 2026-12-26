// What the main screen is like: what its camera hides, its Spaces, and whether something is full screen on it (an app in macOS
// full screen, or a window covering the whole screen: a game, some video players). No permission is needed.
// Needs: nothing outside itself.
// Gives: Camera, Spaces, FullScreen.
import AppKit

/// What the camera hides at the top of the screen, as macOS reports it (so for any model and any display size).
@MainActor enum Camera {
    /// `--notch 200x32` or `--island 88x26` makes believe there is one, for trying it on a Mac without.
    private static func mock(_ flag: String) -> CGSize? {
        let args = CommandLine.arguments
        guard let i = args.firstIndex(of: flag), args.indices.contains(i + 1) else { return nil }
        let n = args[i + 1].split(separator: "x").compactMap { Double($0) }
        return n.count == 2 ? CGSize(width: n[0], height: n[1]) : nil
    }
    private static let notch = mock("--notch"), island = mock("--island")

    /// Its place on the screen, and whether it floats in the menu bar (the island of the MacBook Pro with the OLED screen).
    static func on(_ screen: NSScreen) -> (rect: CGRect, isIsland: Bool)? {
        let f = screen.frame, bar = f.maxY - screen.visibleFrame.maxY
        func place(_ size: CGSize, _ midX: CGFloat, down: CGFloat) -> CGRect {
            CGRect(x: midX - size.width / 2, y: f.maxY - down - size.height, width: size.width, height: size.height)
        }
        if let notch { return (place(notch, f.midX, down: 0), false) }
        if let island { return (place(island, f.midX, down: max(2, ((bar - island.height) / 2).rounded())), true) }
        let height = screen.safeAreaInsets.top
        guard height > 0, let left = screen.auxiliaryTopLeftArea, let right = screen.auxiliaryTopRightArea, right.minX > left.maxX else { return nil }
        let width = right.minX - left.maxX, midX = (left.maxX + right.minX) / 2
        // macOS gives the island's width, not its height: a notch is far wider than this, an island narrower.
        guard width < 3 * height else { return (place(CGSize(width: width, height: height), midX, down: 0), false) }
        return (place(CGSize(width: width, height: height - 6), midX, down: 3), true)
    }
}

/// The main screen's Spaces: its desktops, and one for each app in macOS full screen. A pill that already lives in a Space
/// comes in with it, from the switch's first frame; macOS tells apps about a switch only once it is over.
@MainActor enum Spaces {
    struct Now { let desktops: [Int], full: [Int], isFull: Bool }

    // macOS has no public way to ask about Spaces or to choose a window's, so this uses the window server's own calls.
    // If a macOS update takes them away, one pill moves between the two places after each switch instead.
    private typealias Connection = @convention(c) () -> Int32
    private typealias List = @convention(c) (Int32) -> Unmanaged<CFArray>?
    private typealias Change = @convention(c) (Int32, CFArray, CFArray) -> Void
    private typealias Make = @convention(c) (Int32, Int, CFDictionary?) -> Int
    private typealias Of = @convention(c) (Int32, Int32, CFArray) -> Unmanaged<CFArray>?
    private static func call<T>(_ name: String, _ type: T.Type) -> T? {
        dlsym(UnsafeMutableRawPointer(bitPattern: -2), name).map { unsafeBitCast($0, to: type) }
    }
    private static let connection = call("CGSMainConnectionID", Connection.self), list = call("CGSCopyManagedDisplaySpaces", List.self)
    private static let add = call("CGSAddWindowsToSpaces", Change.self), remove = call("CGSRemoveWindowsFromSpaces", Change.self)
    private static let of = call("CGSCopySpacesForWindows", Of.self)
    /// A Space of the app's own that is never shown: the full-screen pill waits in it while nothing is full screen.
    private static let parking: Int? = connection.flatMap { c in call("CGSSpaceCreate", Make.self)?(c(), 1, nil) }
    /// Failed tries in a row: at 0 to read the Spaces, else to place the window of that number.
    private static var failures: [Int: Int] = [:]

    /// A pill can be put in the Spaces it belongs to.
    static var canPlace: Bool {
        connection != nil && list != nil && add != nil && remove != nil && of != nil && parking != nil
            && !failures.values.contains { $0 > 3 } && !FullScreen.isIgnored && !FullScreen.isForced
    }

    static func now(_ screen: NSScreen) -> Now? {
        guard let connection, let list, let displays = list(connection())?.takeRetainedValue() as? [[String: Any]] else {
            failures[0, default: 0] += 1
            return nil
        }
        failures[0] = nil
        let id = (screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?.uint32Value ?? 0
        let uuid = CGDisplayCreateUUIDFromDisplayID(id).map { CFUUIDCreateString(nil, $0.takeRetainedValue()) as String }
        guard let display = displays.first(where: { $0["Display Identifier"] as? String == uuid }) ?? displays.first else { return nil }
        func ids(_ isFull: Bool) -> [Int] {
            (display["Spaces"] as? [[String: Any]] ?? []).filter { ($0["type"] as? Int == 4) == isFull }.compactMap { ($0["id64"] ?? $0["ManagedSpaceID"]) as? Int }
        }
        return Now(desktops: ids(false), full: ids(true), isFull: (display["Current Space"] as? [String: Any])?["type"] as? Int == 4)
    }

    /// Keeps the window in just these Spaces, new ones included; with none, out of sight in the app's own. Says whether it is.
    @discardableResult static func keep(_ window: NSWindow, in wanted: [Int]) -> Bool {
        guard canPlace, let connection, let add, let remove, let parking else { return false }
        let id = window.windowNumber, number = [id] as CFArray, wanted = Set(wanted), has = spaces(of: number)
        guard has != wanted else { failures[id] = nil; return true }
        let new = wanted.subtracting(has), old = has.subtracting(wanted)
        // (The window server doesn't list the app's own Space among a window's.)
        add(connection(), number, (wanted.isEmpty ? [parking] : Array(new)) as CFArray)
        if !old.isEmpty { remove(connection(), number, Array(old) as CFArray) }
        guard spaces(of: number) != wanted else { failures[id] = nil; return true }
        failures[id, default: 0] += 1
        return false
    }

    private static func spaces(of number: CFArray) -> Set<Int> {
        guard let connection, let of else { return [] }
        return Set(of(connection(), 7, number)?.takeRetainedValue() as? [Int] ?? [])
    }
}

@MainActor enum FullScreen {
    /// `--menu-bar` and `--corner` put the pill in that place whatever the screen shows, for checking it there.
    static let isIgnored = CommandLine.arguments.contains("--menu-bar"), isForced = CommandLine.arguments.contains("--corner")

    /// An app in macOS full screen, in a Space of its own.
    static func isSpace(_ screen: NSScreen) -> Bool { isForced || !isIgnored && Spaces.now(screen)?.isFull == true }

    /// With the menu bar and the Dock both set to hide, a window that is only zoomed covers the whole screen too, and nothing
    /// about the window tells it from a game's: there it counts only for an app that is a game or a video player.
    private static var isZoomCovering: Bool {
        func isOn(_ key: String, _ app: CFString) -> Bool { (CFPreferencesCopyAppValue(key as CFString, app) as? NSNumber)?.boolValue == true }
        return isOn("_HIHideMenuBar", kCFPreferencesAnyApplication) && isOn("autohide", "com.apple.dock" as CFString)
    }

    /// Players that fill the screen with a window of their own, not in a Space.
    private static let players: Set = ["org.videolan.vlc", "com.colliderli.iina", "io.mpv", "com.firecore.infuse"]
    /// Folders the game shops install into.
    private static let shops = ["/steamapps/", "/GOG Games/", "/Epic Games/"]

    /// The app says it is a game, sits in a game shop's folder, or is one of those players.
    static func isGameOrPlayer(category: String?, path: String, id: String?) -> Bool {
        category?.hasPrefix("public.app-category.") == true && category?.hasSuffix("games") == true
            || shops.contains { path.localizedCaseInsensitiveContains($0) } || players.contains(id?.lowercased() ?? "")
    }
    private static func isGameOrPlayer(_ app: NSRunningApplication) -> Bool {
        let place = app.bundleURL
        return isGameOrPlayer(category: place.flatMap(Bundle.init(url:))?.object(forInfoDictionaryKey: "LSApplicationCategoryType") as? String,
                              path: (place ?? app.executableURL)?.path ?? "", id: app.bundleIdentifier)
    }

    /// The app in front has a window covering the whole screen.
    static func isCovered(_ screen: NSScreen) -> Bool {
        guard !isIgnored, let app = NSWorkspace.shared.frontmostApplication, app.processIdentifier != getpid(), !isZoomCovering || isGameOrPlayer(app) else { return false }
        // The main screen starts at 0, 0 in the window server's space.
        return windows(of: app.processIdentifier).contains { $0.contains(CGRect(origin: .zero, size: screen.frame.size).insetBy(dx: 1, dy: 1)) }
    }

    /// Where an app's ordinary windows are, of those on a screen now.
    static func windows(of pid: pid_t) -> [CGRect] {
        let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        return all.filter { $0[kCGWindowOwnerPID as String] as? pid_t == pid && $0[kCGWindowLayer as String] as? Int == 0 }
            .compactMap { ($0[kCGWindowBounds as String] as? NSDictionary).flatMap { CGRect(dictionaryRepresentation: $0) } }
    }
}
