// The pill, the list it opens into and the tab it tucks into, drawn as one shape: the list grows out of the pill in one piece,
// in step with it. Colours are PulseWise's own (its dark set).
// Needs: Chat (Chats.swift), PillLayout, Spot and PillMode (PillLayout.swift), openChat's Check (Check.swift).
// Gives: PillFace (all of it at any moment).
import SwiftUI

enum Ink {
    static let run = Color(hex: 0x4C8DF6), done = Color(hex: 0x3FB950), warn = Color(hex: 0xE3B341), fail = Color(hex: 0xF85149)
    static let t1 = Color(hex: 0xECECEC), t2 = Color(hex: 0xA9A9A9), track = Color.white.opacity(0.18)
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255)
    }
}

extension Chat {
    var tint: Color { look == .waiting ? Ink.warn : look == .done ? Ink.done : Ink.run }
    /// The figure on the pill ("42%", "Needs you", "Done"), and what the list adds after it (" · 10 min left").
    var figure: String { look == .waiting ? "Needs you" : look == .done ? "Done" : "\(Int(pct.rounded()))%" }
    func rest(_ now: Date) -> String { leftText(now).map { " · " + $0 } ?? "" }
}

/// PulseWise's mark, from its own drawing (256 units wide).
struct PulseMark: Shape {
    func path(in r: CGRect) -> Path {
        let k: CGFloat = r.width / 232
        let points: [(CGFloat, CGFloat)] = [(24, 136), (88, 136), (111.6, 48), (154.5, 208), (173.8, 136), (232, 136)]
        var p = Path()
        p.addLines(points.map { x, y in CGPoint(x: r.minX + (x - 12) * k, y: r.midY + (y - 128) * k) })
        return p
    }
}

/// The list's points as beats, each as wide as its share of the work.
struct Beats: View {
    let chat: Chat
    var height: CGFloat = 5
    var body: some View {
        GeometryReader { g in
            let segs = chat.segs ?? []
            // Thinner, and closer together, the more there are: they never run over their room.
            let n = CGFloat(max(1, segs.count)), gap = min(2, g.size.width / (3 * n)), least = min(4, (g.size.width - gap * (n - 1)) / n)
            let total = max(1, segs.reduce(0) { $0 + $1.weight })
            let room = max(0, g.size.width - gap * CGFloat(max(0, segs.count - 1)) - least * CGFloat(segs.count))
            HStack(spacing: gap) {
                ForEach(Array(segs.enumerated()), id: \.offset) { _, s in
                    let w = least + room * (total > 1 ? s.weight / total : 1 / CGFloat(max(1, segs.count)))
                    ZStack(alignment: .leading) {
                        Capsule().fill(Ink.track)
                        if s.fill > 0 || s.state == "done" {
                            Capsule().fill(color(s)).frame(width: min(w, max(height, w * (s.state == "done" ? 1 : min(1, s.fill)))))
                        }
                    }
                    .frame(width: w)
                }
            }
        }
        .frame(height: height)
        .animation(.smooth(duration: 0.5), value: chat.segs)
    }
    private func color(_ s: Seg) -> Color {
        s.state == "done" ? Ink.done : s.state == "failed" ? Ink.fail : chat.look == .waiting ? Ink.warn : Ink.run
    }
}

/// Whether the pointer is over something. (An object, as the Command Line Tools can't build SwiftUI's @State.)
final class Hover: ObservableObject { @Published var isOver = false }

/// Opens the chat in the Claude app, by the same link PulseWise's own rows use.
@MainActor func openChat(_ chat: Chat) {
    if Check.isOn { Check.opened.append(chat.session); return }
    guard chat.canOpen, let host = chat.host,
          let url = URL(string: "claude://code/continue?session=\(host)&source=desktop_action") else { return }
    NSWorkspace.shared.open(url)
}

private func mix(_ a: CGFloat, _ b: CGFloat, _ t: CGFloat) -> CGFloat { a + (b - a) * t }
/// 0 before `a`, 1 after `b`, eased between: a part's own stretch of the whole move.
private func stretch(_ t: CGFloat, _ a: CGFloat, _ b: CGFloat) -> CGFloat {
    let x = min(1, max(0, (t - a) / (b - a)))
    return x * x * (3 - 2 * x)
}

/// A title cut off by a soft fade, so it can widen without its last letters jumping.
struct FadingTitle: View {
    let text: String
    let width: CGFloat
    var body: some View {
        let spill = max(0, PillLayout.width(text, PillLayout.title) - width)
        Text(text).font(Font(PillLayout.title)).foregroundStyle(Ink.t1).fixedSize()
            .frame(width: max(0, width), alignment: .leading)
            .mask(HStack(spacing: 0) {
                Rectangle()
                LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing).frame(width: min(18, spill))
            })
    }
}

/// A chevron pointing up, turned from there: the sideways symbols sit off the middle of their own box.
struct Chevron: View {
    let size: CGFloat, turn: Double
    var body: some View { Image(systemName: "chevron.up").font(.system(size: size, weight: .bold)).rotationEffect(.degrees(turn)) }
}

/// The shape round a notch: flush with the top of the screen, which it meets in two small curves, like the notch itself.
struct NotchShape: Shape {
    /// How far each curve reaches out along the top, and the radius of the bottom corners.
    var ear: CGFloat, round: CGFloat
    /// How far it goes straight up past the top of the screen, where nobody sees it.
    var up: CGFloat = 0
    var animatableData: AnimatablePair<CGFloat, AnimatablePair<CGFloat, CGFloat>> {
        get { .init(ear, .init(round, up)) }
        set { ear = newValue.first; round = newValue.second.first; up = newValue.second.second }
    }
    func path(in whole: CGRect) -> Path {
        let r = CGRect(x: whole.minX, y: whole.minY + up, width: whole.width, height: whole.height - up)
        return Path { p in
            if up > 0 { p.addRect(CGRect(x: whole.minX, y: whole.minY, width: whole.width, height: up)) }
            let left = r.minX + ear, right = r.maxX - ear, round = min(round, r.height / 2)
            p.move(to: CGPoint(x: r.minX, y: r.minY))
            p.addQuadCurve(to: CGPoint(x: left, y: r.minY + ear), control: CGPoint(x: left, y: r.minY))
            p.addArc(tangent1End: CGPoint(x: left, y: r.maxY), tangent2End: CGPoint(x: right, y: r.maxY), radius: round)
            p.addArc(tangent1End: CGPoint(x: right, y: r.maxY), tangent2End: CGPoint(x: right, y: r.minY), radius: round)
            p.addLine(to: CGPoint(x: right, y: r.minY + ear))
            p.addQuadCurve(to: CGPoint(x: r.maxX, y: r.minY), control: CGPoint(x: right, y: r.minY))
        }
    }
}

/// A press area with a soft light under the pointer.
struct Press<Label: View>: View {
    let name: String
    var isLit = true
    /// How far the light, with the label in its middle, keeps in from the edges of the area that takes the press.
    var inset = EdgeInsets()
    let action: () -> Void
    @ViewBuilder let label: (Bool) -> Label
    @StateObject private var hover = Hover()
    var body: some View {
        label(hover.isOver)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(.white.opacity(isLit && hover.isOver ? 0.08 : 0)))
            .padding(inset)
            .contentShape(Rectangle())
            .onHover { hover.isOver = $0 }
            .onTapGesture(perform: action)
            .animation(.easeOut(duration: 0.15), value: hover.isOver)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(name)
            .accessibilityAddTraits(.isButton)
            .accessibilityAction(.default, action)
    }
}

/// The whole pill at any moment: `open` runs 0 (pill) to 1 (list), `tucked` 0 to 1 (the tab at the screen's edge), and
/// `peek` 0 to 1 as the pointer draws the tab out.
struct PillFace: View, Animatable {
    let chats: [Chat]
    let now: Date
    let spot: Spot
    let mode: PillMode
    /// The pill's distance from the top of the screen (and, in the corner, from its side).
    let top: CGFloat, side: CGFloat
    let setTucked: (Bool) -> Void
    /// Nudge was pressed a moment ago.
    var isNudged = false
    var nudge: () -> Void = {}
    /// The most height the list may take, and how far the chats below the main one are scrolled.
    var room: CGFloat = .infinity, scroll: CGFloat = 0
    /// How far the window reaches past the top of the screen: the tab, on that edge, goes up as far.
    var over: CGFloat = 0
    var open: CGFloat, tucked: CGFloat, peek: CGFloat
    private var isCorner: Bool { spot == .corner }

    var animatableData: AnimatablePair<CGFloat, AnimatablePair<CGFloat, CGFloat>> {
        get { .init(open, .init(tucked, peek)) }
        set { open = newValue.first; tucked = newValue.second.first; peek = newValue.second.second }
    }

    var body: some View {
        let at = PillLayout(chats, spot, room: room)
        let full = CGSize(width: mix(at.pill.width, at.list.width, open), height: mix(at.pill.height, at.list.height, open))
        let w = mix(full.width, mix(at.tab.width, at.peeked.width, peek), tucked)
        let h = mix(full.height, mix(at.tab.height, at.peeked.height, peek), tucked)
        let edge: Alignment = isCorner ? .topTrailing : .top, isOnTop = !isCorner && !spot.isIsland, up = isOnTop ? over * tucked : 0
        let anchor: UnitPoint = isCorner ? .topTrailing : .top, leaving = 1 - stretch(open, 0.02, 0.36), scale = full.width / at.list.width
        let inside = ZStack(alignment: edge) {
            // The list grows out of the pill in one piece, in step with the shape, and goes back into it (and on into the
            // tab) the same way: no part of it slides by itself or is cut by the closing edges.
            ZStack(alignment: edge) {
                list(at)
                    .frame(width: at.list.width, height: at.list.height, alignment: .topLeading)
                    .scaleEffect(scale, anchor: anchor)
                    // The two buttons alone keep to the middle of its height, which grows less than its width.
                    .offset(y: at.isSmall ? (full.height - at.list.height * scale) / 2 : 0)
                    .opacity(stretch(open, 0.05, 0.42))
                    // Another look, not the same one moved: it fades in where it belongs.
                    .id(at.isSmall)
                Group {
                    pill(at)
                        .frame(width: at.pill.width, height: at.pill.height, alignment: .topLeading)
                        .opacity(leaving)
                    if spot == .bar, !at.isSmall, let first = chats.first {
                        headline(first, at, full.width, leaving).frame(width: full.width, height: full.height, alignment: .topLeading)
                    }
                }
                .id(at.isSmall)
                .allowsHitTesting(false)
            }
            .frame(width: full.width, height: full.height, alignment: edge)
            .scaleEffect(w / full.width, anchor: anchor)
            .opacity(1 - stretch(tucked, 0, 0.5))
            tab(w, h, up).opacity(stretch(tucked, 0.5, 0.95))
        }
        .frame(width: w, height: h, alignment: edge)
        .padding(.top, up)
        Group {
            if spot.isIsland {
                let round = mix(mix(at.pill.height / 2, 18, open), mix(at.tab.height / 2, 14, peek), tucked)
                let shape = RoundedRectangle(cornerRadius: round, style: .continuous)
                inside.background(.black)
                    .overlay(shape.strokeBorder(.white.opacity(0.14 * open * (1 - tucked)), lineWidth: 1).allowsHitTesting(false))
                    .clipShape(shape)
            } else if spot.camera != nil {
                // At rest it is one black shape with the notch; the list gets the thin edge that sets it off a dark window.
                let ear = mix(mix(6, 10, open), chats.calling == nil ? mix(0, 5, peek) : 5, tucked)
                let shape = NotchShape(ear: ear, round: mix(mix(11, 18, open), 10, tucked), up: up)
                inside.padding(.horizontal, ear)
                    .background(.black)
                    .overlay(shape.stroke(.white.opacity(0.14 * open * (1 - tucked)), lineWidth: 2).allowsHitTesting(false))
                    .clipShape(shape)
            } else {
                let round = mix(mix(13, 18, open), mix(5, 9, peek), tucked), flat = round * (1 - tucked)
                // On the tab, the corners on the screen's edge are square.
                let shape = UnevenRoundedRectangle(topLeadingRadius: isCorner ? round : flat, bottomLeadingRadius: round,
                                                   bottomTrailingRadius: isCorner ? flat : round, topTrailingRadius: flat, style: .continuous)
                inside.background(.black)
                    .clipShape(shape)
                    // Tucked away, the outline runs off the screen on the side that touches its edge, where it would show as a gap.
                    .overlay(shape.strokeBorder(.white.opacity(0.14), lineWidth: 1).padding(isCorner ? .trailing : .top, -tucked).allowsHitTesting(false))
            }
        }
        .padding(.top, over - up + (isOnTop ? mix(top, 0, tucked) : top))
        .padding(.trailing, isCorner ? mix(side, 0, tucked) : 0)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: edge)
        .environment(\.colorScheme, .dark)
    }

    /// What only the pill shows: it stays where it is and fades as the list comes.
    @ViewBuilder private func pill(_ at: PillLayout) -> some View {
        let middle = at.pill.height / 2
        if let first = chats.first {
            if at.isSmall {
                filling(PulseMark(), first, Self.line).frame(width: 17, height: 14).offset(x: at.pad, y: middle - 7)
                if spot.camera != nil {
                    filling(Circle().rotation(.degrees(-90)), first, .init(lineWidth: 2, lineCap: .round))
                        .frame(width: PillLayout.ring - 2, height: PillLayout.ring - 2)
                        .offset(x: at.pill.width - at.figureRight - PillLayout.ring + 1, y: middle - PillLayout.ring / 2 + 1)
                }
            } else if spot != .bar {
                mark(first).offset(x: at.pad, y: middle - 7)
                figure(first)
                    .frame(width: at.pill.width - at.figureRight, height: 16, alignment: .trailing).offset(y: middle - 8)
            }
        }
        // Yellow while one of those others waits for the person, else green while one has finished.
        Text(at.plus).font(Font(PillLayout.plus)).foregroundStyle(chats.callingBehind?.tint ?? Ink.t2).fixedSize()
            .frame(width: spot.camera != nil ? nil : at.pill.width - at.pad, height: 16, alignment: .trailing)
            .offset(x: spot.camera != nil ? at.pad + 23 : 0, y: middle - 8)
    }

    private func figure(_ chat: Chat) -> some View {
        Text(chat.figure).font(Font(PillLayout.figure)).foregroundStyle(chat.look == .working ? Ink.t1 : chat.tint).fixedSize()
    }
    private func rest(_ chat: Chat) -> some View {
        Text(chat.rest(now)).font(Font(PillLayout.rest)).foregroundStyle(Ink.t2).fixedSize()
    }
    private func mark(_ chat: Chat) -> some View {
        PulseMark().stroke(chat.tint, style: Self.line).frame(width: 17, height: 14)
    }
    /// An outline in grey, in the chat's colour as far as its work is done.
    private func filling(_ shape: some Shape, _ chat: Chat, _ line: StrokeStyle) -> some View {
        let done = chat.look == .working ? min(1, max(0, chat.pct / 100)) : 1
        return ZStack { shape.stroke(Ink.track, style: line); shape.trim(from: 0, to: done).stroke(chat.tint, style: line) }
    }
    private static let line = StrokeStyle(lineWidth: 1.8, lineCap: .round, lineJoin: .round)

    /// The first chat's name and figure, which the pill in the menu bar and the list both show: each goes from its place
    /// in the one to its place in the other in a straight line. The pill's mark goes with the name and its small beats with
    /// the figure, so the row keeps its gaps while those two fade.
    @ViewBuilder private func headline(_ chat: Chat, _ at: PillLayout, _ w: CGFloat, _ leaving: CGFloat) -> some View {
        let restW = PillLayout.width(chat.rest(now), PillLayout.rest), size = mix(PillLayout.small, 1, open)
        let y = mix(at.pill.height / 2, at.rows[0].minY + 18, open) - 8, x = mix(at.titleX, PillLayout.inset, open)
        let figureEnd = w - mix(at.figureRight, PillLayout.inset + restW, open)
        mark(chat).offset(x: x - PillLayout.markStep, y: y + 1).opacity(leaving)
        if at.hasBeats {
            Beats(chat: chat, height: 5).frame(width: PillLayout.smallBeats)
                .offset(x: figureEnd - PillLayout.width(chat.figure, PillLayout.figure) - 8 - PillLayout.smallBeats, y: y + 5.5).opacity(leaving)
        }
        FadingTitle(text: chat.name, width: mix(at.titleW, nameWidth(chat), open) / size)
            .scaleEffect(size, anchor: .leading)
            .frame(height: 16)
            .offset(x: x, y: y)
        figure(chat)
            .overlay(alignment: .trailing) { rest(chat).offset(x: restW).opacity(stretch(open, 0.84, 1)) }
            .frame(width: max(0, figureEnd), height: 16, alignment: .trailing)
            .offset(y: y)
    }

    /// The chats in the list, each with its place.
    private var listed: [(offset: Int, element: Chat)] { chats.isOnlyInView ? [] : Array(chats.enumerated()) }

    /// Keeps the scrolling rows to their part of the list. They fade out at the end where more follow.
    private func reel(_ at: PillLayout) -> some View {
        let fade: CGFloat = 26, above = min(1, max(0, scroll / fade)), below = min(1, max(0, (at.travel - scroll) / fade))
        return VStack(spacing: 0) {
            LinearGradient(colors: [.black.opacity(1 - above), .black], startPoint: .top, endPoint: .bottom).frame(height: min(fade, at.reel.height / 2))
            Rectangle().fill(.black)
            LinearGradient(colors: [.black, .black.opacity(1 - below)], startPoint: .top, endPoint: .bottom).frame(height: min(fade, at.reel.height / 2))
        }
        .frame(width: at.reel.width, height: at.reel.height).offset(x: at.reel.minX, y: at.reel.minY)
        .frame(width: at.list.width, height: at.list.height, alignment: .topLeading)
    }
    /// A thin bar beside them that shows which part of them is in sight.
    @ViewBuilder private func thumb(_ at: PillLayout) -> some View {
        let track = at.reel.height - 2 * PillLayout.gap, length = max(24, track * at.reel.height / (at.reel.height + at.travel))
        if at.travel > 0, track > length {
            Capsule().fill(.white.opacity(0.34)).frame(width: 3, height: length)
                .offset(x: at.lead + PillLayout.listWidth - PillLayout.gap / 2 - 1.5,
                        y: at.reel.minY + PillLayout.gap + (track - length) * min(1, max(0, scroll / at.travel)))
        }
    }

    /// The room a chat's name gets in its row.
    private func nameWidth(_ chat: Chat) -> CGFloat {
        let taken = PillLayout.width(chat.figure, PillLayout.figure) + PillLayout.width(chat.rest(now), PillLayout.rest)
        return min(PillLayout.width(chat.name, PillLayout.title), PillLayout.textWidth - taken - 12)
    }

    @ViewBuilder private func list(_ at: PillLayout) -> some View {
        presses(at)
        // Only the press areas under them take the pointer.
        Group {
            if let first = listed.first { row(first.element, at.rows[0].minY, PillLayout.inset + at.lead, hasHeadline: spot != .bar) }
            ZStack(alignment: .topLeading) {
                ForEach(listed.dropFirst(), id: \.element.id) { i, chat in
                    row(chat, at.row(i, scroll).minY, PillLayout.inset + at.lead, hasHeadline: true)
                }
            }
            .frame(width: at.list.width, height: at.list.height, alignment: .topLeading)
            .mask { reel(at) }
            thumb(at)
            // With no Nudge beside the camera, the mark has that side.
            if spot.camera != nil, at.nudge == nil, let first = chats.first { mark(first).offset(x: at.side / 2 - 8.5, y: at.tuck.midY - 7) }
        }
        .allowsHitTesting(false)
    }

    @ViewBuilder private func row(_ chat: Chat, _ y: CGFloat, _ left: CGFloat, hasHeadline: Bool) -> some View {
        let width = PillLayout.textWidth
        if hasHeadline {
            FadingTitle(text: chat.name, width: nameWidth(chat)).frame(height: 16).offset(x: left, y: y + 10)
            HStack(spacing: 0) { figure(chat); rest(chat) }
                .frame(width: width, height: 16, alignment: .trailing).offset(x: left, y: y + 10)
        }
        if chat.segs?.isEmpty == false { Beats(chat: chat, height: 6).frame(width: width).offset(x: left, y: y + 32) }
        if chat.look != .done, let point = chat.point {
            Text(point).font(.system(size: 11)).foregroundStyle(Ink.t2).lineLimit(1)
                .frame(width: width, height: 14, alignment: .leading).offset(x: left, y: y + 44)
        }
    }

    /// The list's press areas: a row opens its chat, the hand nudges the working ones, the chevron tucks the list away.
    @ViewBuilder private func presses(_ at: PillLayout) -> some View {
        Group {
            if let first = listed.first, first.element.canOpen {
                // With one chat the whole list is that row, so a light on it would only look like a second box.
                press("Open \(first.element.name)", at.rows[0], at.reach(at.rows[0]), isLit: chats.count > 1, action: { openChat(first.element) }) { _ in Color.clear }
            }
            ZStack(alignment: .topLeading) {
                ForEach(listed.dropFirst(), id: \.element.id) { i, chat in
                    if chat.canOpen, let reach = at.rowReach(i, scroll) {
                        press("Open \(chat.name)", at.row(i, scroll), reach, action: { openChat(chat) }) { _ in Color.clear }
                    }
                }
            }
            .frame(width: at.list.width, height: at.list.height, alignment: .topLeading)
            .mask { reel(at) }
            if let light = at.nudge {
                press(isNudged ? "Nudged" : "Nudge: ask the working chats to update their lists", light, at.reach(light), action: nudge) { isOver in
                    Image(systemName: isNudged ? "checkmark" : "hand.tap").font(.system(size: isNudged ? 10 : 12, weight: .semibold))
                        .foregroundStyle(isNudged ? Ink.done : isOver ? Ink.t1 : Ink.t2)
                }
            }
            press("Tuck away", at.tuck, at.reach(at.tuck), action: { setTucked(true) }) { isOver in
                Chevron(size: 10, turn: isCorner ? 90 : 0)
                    .foregroundStyle(isOver ? Ink.t1 : Ink.t2)
            }
        }
        .allowsHitTesting(mode == .list)
    }

    /// (A row partly out of sight has a light that goes on past its `reach`: the inset is then less than nothing.)
    private func press(_ name: String, _ light: CGRect, _ reach: CGRect, isLit: Bool = true, action: @escaping () -> Void,
                       @ViewBuilder label: @escaping (Bool) -> some View) -> some View {
        Press(name: name, isLit: isLit, inset: EdgeInsets(top: light.minY - reach.minY, leading: light.minX - reach.minX,
                                                                 bottom: reach.maxY - light.maxY, trailing: reach.maxX - light.maxX), action: action, label: label)
            .frame(width: reach.width, height: reach.height)
            .offset(x: reach.minX, y: reach.minY)
    }

    /// Tucked away: a sliver on the screen's edge. The pointer draws it out and shows its chevron; a press opens the
    /// list. A small line on it is yellow while a chat waits for the person, green when one has just finished.
    /// `up`: how far it goes on past the top of the screen.
    private func tab(_ w: CGFloat, _ h: CGFloat, _ up: CGFloat) -> some View {
        Press(name: "Open PulseWise Live", isLit: false, action: { setTucked(false) }) { _ in
            let calling = chats.calling, below = spot.camera.map { max(0, h - $0.height) }
            ZStack {
                Capsule().fill(calling?.tint ?? .clear).frame(width: isCorner ? 2.5 : 20, height: isCorner ? 20 : 2.5)
                    .opacity(1 - stretch(peek, 0, 0.5))
                Chevron(size: 11, turn: isCorner ? -90 : 180)
                    .foregroundStyle(calling?.tint ?? Ink.t1)
                    .opacity(stretch(peek, 0.25, 0.9))
            }
            // Below the notch, where it can be seen.
            .frame(height: below).frame(maxHeight: .infinity, alignment: below == nil ? .center : .bottom)
            .padding(.top, up)
        }
        .frame(width: w, height: h + up)
        .offset(y: -up)
        .allowsHitTesting(mode == .tab)
    }
}
