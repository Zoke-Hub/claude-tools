// Every size and place in the pill, its list and its tab, worked out from the text itself, so the window and the drawing
// always agree.
// Needs: Chat, with the figure it shows (Chats.swift, PillView.swift).
// Gives: PillLayout, Spot (where the pill lives) and PillMode.
import SwiftUI

/// Where the pill lives: in the menu bar, in the top-right corner while something is full screen, or, on a Mac whose
/// camera sits in a notch or a floating island (its size here), always round that.
enum Spot: Equatable {
    case bar, corner, notch(CGSize), island(CGSize)
    /// What the camera hides.
    var camera: CGSize? { switch self { case .notch(let size), .island(let size): size; default: nil } }
    var isIsland: Bool { if case .island = self { true } else { false } }
}

/// Every size and place, worked out from the text itself, so the window and the drawing always agree.
struct PillLayout {
    static let pillHeight: CGFloat = 26, listWidth: CGFloat = 380
    /// The one margin round every light in the list: to the list's edges, and between one light and the next.
    static let gap: CGFloat = 6
    /// A button's thickness: its rounded ends then follow the list's own corners (18, less the margin).
    static let button: CGFloat = 24
    static let title = NSFont.systemFont(ofSize: 13, weight: .semibold)
    static let figure = NSFont.monospacedDigitSystemFont(ofSize: 12, weight: .semibold)
    static let rest = NSFont.monospacedDigitSystemFont(ofSize: 12, weight: .medium)
    static let plus = NSFont.monospacedDigitSystemFont(ofSize: 11, weight: .medium)
    /// The title's size on the pill, as a share of its size in the list.
    static let small: CGFloat = 12 / 13

    /// The text's distance from the list's edges, and the room that leaves it.
    static let inset: CGFloat = 18, textWidth = listWidth - 2 * inset
    /// The mark with the space after it, and the small beats, on the pill in the menu bar.
    static let markStep: CGFloat = 25, smallBeats: CGFloat = 84
    /// A button's width where there is nothing but the buttons.
    static let loneButton: CGFloat = 44

    private let hasCamera: Bool
    /// The person is looking at the only chat, which shows its pulse itself: the pill is just the mark, filled as far as the
    /// work is done, and opens into the two buttons alone.
    let isSmall: Bool
    /// On the pill: where the first thing starts, the name, and how far the figure ends from the right.
    let pad: CGFloat, titleX: CGFloat, titleW: CGFloat, figureRight: CGFloat
    let hasBeats: Bool
    let plus: String
    /// The tab at rest, and drawn out under the pointer.
    let pill: CGSize, list: CGSize, tab: CGSize, peeked: CGSize
    /// The chats' rows, the main one's first (at the top, next to the pill). It stays there; the others scroll below it, inside
    /// `reel`, by up to `travel` (0 when all of them fit). These are their places before any scrolling.
    let rows: [CGRect]
    let reel: CGRect, travel: CGFloat
    /// The strip of buttons, along the bottom or down the left side in the corner (where the rows start `lead` further in to
    /// make room for it): Nudge and the chevron that tucks the list away, half of it each. Round a camera, one on either side.
    let nudge: CGRect?, tuck: CGRect
    let lead: CGFloat
    /// Round a camera: the room on either side of it in the list.
    let side: CGFloat

    /// The small ring on the far side of a camera from the mark.
    static let ring: CGFloat = 12

    static func width(_ s: String, _ font: NSFont) -> CGFloat { ceil((s as NSString).size(withAttributes: [.font: font]).width) }

    /// `room`: the most height the list may take.
    init(_ chats: [Chat], _ spot: Spot, room: CGFloat = .infinity) {
        let isCorner = spot == .corner, camera = spot.camera
        hasCamera = camera != nil
        isSmall = chats.isOnlyInView
        let first = chats.first, figureW = isSmall ? Self.ring : Self.width(first?.figure ?? "", Self.figure)
        plus = chats.count > 1 ? "+\(chats.count - 1)" : ""
        let plusW = plus.isEmpty ? 0 : Self.width(plus, Self.plus)
        // The mark and "+N" to the left of a camera, the figure to its right, each in the middle of an equal wing.
        let markW = 17 + (plus.isEmpty ? 0 : 6 + plusW)
        let wing = max(markW, figureW) + 20
        side = isSmall ? Self.loneButton + 2 * Self.gap : (Self.listWidth - (camera?.width ?? 0)) / 2
        pad = camera != nil ? (wing - markW) / 2 : isCorner ? 10 : 12
        titleX = pad + Self.markStep
        titleW = spot != .bar ? 0 : min(150, ceil(Self.width(first?.name ?? "", Self.title) * Self.small))
        hasBeats = spot == .bar && !isSmall && first?.look == .working && first?.segs?.isEmpty == false
        figureRight = camera != nil ? (wing - figureW) / 2 : pad + (plus.isEmpty ? 0 : plusW + 8)
        let figureX = titleX + (isCorner ? 0 : titleW + 8 + (hasBeats ? Self.smallBeats + 8 : 0))
        pill = camera.map { CGSize(width: $0.width + 2 * wing, height: $0.height) }
            ?? CGSize(width: isSmall ? 17 + 2 * pad : figureX + figureW + figureRight, height: Self.pillHeight)
        lead = isCorner && !isSmall ? Self.button + Self.gap : 0
        // Round a camera the buttons sit beside it, and the rows begin below both.
        let top = camera.map { max(Self.button + 2 * Self.gap, $0.height) } ?? Self.gap
        var y = top
        var rows: [CGRect] = []
        for chat in isSmall ? [] : chats {
            let h: CGFloat = chat.look != .done && chat.point != nil ? 68 : 48
            rows.append(CGRect(x: Self.gap + lead, y: y, width: Self.listWidth - 2 * Self.gap, height: h))
            y += h + Self.gap
        }
        self.rows = rows
        // Where the screen is too low for every row, the list keeps to it and they scroll; never lower than the main chat's row
        // and half of the next. (In the menu bar the buttons come under them.)
        let under = camera != nil || isCorner ? 0 : Self.button + Self.gap, whole = y
        if rows.count > 1 { y = min(whole, max(room - under, rows[1].midY)) }
        travel = whole - y
        reel = rows.count < 2 ? .zero : CGRect(x: lead, y: rows[0].maxY + Self.gap / 2, width: Self.listWidth,
                                              height: y - (under > 0 ? Self.gap / 2 : 0) - rows[0].maxY - Self.gap / 2)
        let canNudge = chats.contains(where: \.isNudgeable)
        let width = !isSmall ? Self.listWidth : hasCamera ? (camera?.width ?? 0) + 2 * side
            : (canNudge ? 2 : 1) * (Self.loneButton + Self.gap) + Self.gap
        // The buttons run down the side of the rows in the corner, and along the bottom in the menu bar.
        let isUpright = isCorner && !isSmall
        list = CGSize(width: width + lead, height: camera != nil || isUpright ? y : y + Self.button + Self.gap)
        let strip = isUpright ? CGRect(x: Self.gap, y: Self.gap, width: Self.button, height: list.height - 2 * Self.gap)
            : CGRect(x: Self.gap, y: y, width: width - 2 * Self.gap, height: Self.button)
        if camera != nil {
            let button = CGRect(x: Self.gap, y: Self.gap, width: side - 2 * Self.gap, height: top - 2 * Self.gap)
            nudge = canNudge ? button : nil
            tuck = button.offsetBy(dx: width - side, dy: 0)
        } else if canNudge {
            let edge: CGRectEdge = isUpright ? .minYEdge : .minXEdge, half = ((isUpright ? strip.height : strip.width) - Self.gap) / 2
            nudge = strip.divided(atDistance: half, from: edge).slice
            tuck = strip.divided(atDistance: half + Self.gap, from: edge).remainder
        } else {
            nudge = nil
            tuck = strip
        }
        if let camera {
            // Tucked away it is gone behind the camera, and shows below it only while a chat needs the person or has just finished.
            tab = chats.calling == nil ? CGSize(width: camera.width - 4, height: camera.height - 2) : CGSize(width: camera.width, height: camera.height + 7)
            peeked = CGSize(width: camera.width, height: camera.height + 20)
        } else {
            tab = isCorner ? CGSize(width: 7, height: 48) : CGSize(width: 48, height: 7)
            peeked = isCorner ? CGSize(width: 20, height: 56) : CGSize(width: 56, height: 20)
        }
    }

    /// Where a chat's row is with the others scrolled that far, and the area of it that takes presses (nil out of sight).
    func row(_ i: Int, _ scroll: CGFloat) -> CGRect { i == 0 ? rows[0] : rows[i].offsetBy(dx: 0, dy: -scroll) }
    func rowReach(_ i: Int, _ scroll: CGFloat) -> CGRect? {
        if i == 0 { return reach(rows[0]) }
        // As wide as the first one's, half-way to the next on either side; the last one's goes on to the list's edge.
        let wide = reach(rows[0]), half = Self.gap / 2, r = rows[i].offsetBy(dx: 0, dy: -scroll)
        let whole = CGRect(x: wide.minX, y: r.minY - half, width: wide.width, height: r.height + half + (i == rows.count - 1 ? Self.gap : half))
        let seen = whole.intersection(reel)
        return seen.isNull || seen.height < 1 ? nil : seen
    }

    /// The area that takes a light's presses: out to the list's edge, or half-way to the next light, so no gap is dead.
    /// (The first row's goes up round the camera, under the two buttons'. With no rows the buttons meet below it.)
    func reach(_ light: CGRect) -> CGRect {
        let half = Self.gap / 2
        if hasCamera, isSmall {
            let whole = CGRect(origin: .zero, size: list)
            return nudge == nil ? whole : whole.divided(atDistance: list.width / 2, from: light == tuck ? .maxXEdge : .minXEdge).slice
        }
        let left = light.minX <= Self.gap ? 0 : light.minX - half, isTop = light.minY <= Self.gap || hasCamera && light == rows.first
        let top = isTop ? 0 : light.minY - half
        let right = light.maxX >= list.width - Self.gap ? list.width : light.maxX + half
        let bottom = light.maxY >= list.height - Self.gap ? list.height : light.maxY + half
        return CGRect(x: left, y: top, width: right - left, height: bottom - top)
    }

    func size(_ mode: PillMode, isPeeking: Bool) -> CGSize { mode == .list ? list : mode == .pill ? pill : isPeeking ? peeked : tab }
}

enum PillMode { case tab, pill, list }
