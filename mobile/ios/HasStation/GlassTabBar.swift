import SwiftUI

struct TabItem<Tag: Hashable>: Identifiable, Equatable {
    var tag: Tag
    var title: String
    var icon: String
    /// The picture behind the page and the bar below it.
    var picture = "PageWaves"
    var id: Tag { tag }
}

private struct TabShownKey: EnvironmentKey { static let defaultValue = true }

extension EnvironmentValues {
    /// False while the page is kept in the background because another tab is open. Pages start and stop live work by it:
    /// a page stays in place when another tab opens, so onAppear and onDisappear don't tell.
    var tabShown: Bool {
        get { self[TabShownKey.self] }
        set { self[TabShownKey.self] = newValue }
    }
}

private struct SetPagePictureKey: EnvironmentKey { static let defaultValue: (String?) -> Void = { _ in } }

extension EnvironmentValues {
    /// A page with its own background picture gives its name here, so the bar below continues the same picture; nil ends it.
    var setPagePicture: (String?) -> Void {
        get { self[SetPagePictureKey.self] }
        set { self[SetPagePictureKey.self] = newValue }
    }
}

/// Pages with the glass bar below them. The bar has its own space, so it never covers a page's last row.
/// Not a TabView: on a real iPhone a tab came up empty after other tabs were added before it, once the person's access had loaded.
/// A page is made when it is first opened and then kept, so nothing half done is lost.
struct GlassTabs<Tag: Hashable, Page: View>: View {
    @Binding var selection: Tag
    var items: [TabItem<Tag>]
    var again: (Tag) -> Void
    @ViewBuilder var page: (Tag) -> Page
    @State private var opened: Set<Tag> = []
    @State private var typing = false
    @State private var pictures: [Tag: String] = [:]

    private var picture: String { pictures[selection] ?? items.first { $0.tag == selection }?.picture ?? "PageWaves" }

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                ForEach(items) { item in
                    let shown = item.tag == selection
                    if shown || opened.contains(item.tag) {
                        page(item.tag)
                            .environment(\.tabShown, shown)
                            .environment(\.setPagePicture, { pictures[item.tag] = $0 })
                            .opacity(shown ? 1 : 0)
                            .allowsHitTesting(shown)
                            .accessibilityHidden(!shown)
                            .zIndex(shown ? 1 : 0)
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            if !typing { GlassTabBar(selection: $selection, items: items, again: again) }
        }
        .background(PageBackground(picture: picture))
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in typing = true }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in typing = false }
        .onAppear { opened.insert(selection) }
        .onChange(of: selection) { opened.insert($0) }
        .onChange(of: items) { now in
            if !now.contains(where: { $0.tag == selection }), let first = now.first { selection = first.tag }
        }
    }
}

/// A glass capsule with a round lens over the current tab.
struct GlassTabBar<Tag: Hashable>: View {
    @Binding var selection: Tag
    var items: [TabItem<Tag>]
    var again: (Tag) -> Void
    @Environment(\.accessibilityReduceMotion) private var still

    private let barHeight: CGFloat = 66
    private let lensSize: CGFloat = 82
    private let inset: CGFloat = 8

    private var position: Int { items.firstIndex { $0.tag == selection } ?? 0 }

    var body: some View {
        GeometryReader { space in
            let step = (space.size.width - inset * 2) / CGFloat(max(items.count, 1))
            let center = inset + step * (CGFloat(position) + 0.5)
            ZStack {
                GlassCapsule().frame(height: barHeight)
                GlassLens().frame(width: lensSize, height: lensSize).position(x: center, y: space.size.height / 2)
                HStack(spacing: 0) {
                    ForEach(items) { item in button(item) }
                }
                .padding(.horizontal, inset)
            }
            .animation(still ? nil : .spring(response: 0.35, dampingFraction: 0.78), value: position)
        }
        .frame(maxWidth: 480)
        .frame(height: lensSize)
        .padding(.horizontal, 14)
        .padding(.vertical, 4)
        .dynamicTypeSize(...DynamicTypeSize.large)
    }

    private func button(_ item: TabItem<Tag>) -> some View {
        let on = item.tag == selection
        return Button {
            if on { again(item.tag) } else { selection = item.tag }
        } label: {
            VStack(spacing: 4) {
                AppIcon(name: item.icon, size: 23, weight: .semibold, assetHeight: 26).frame(height: 28)
                Text(item.title).font(.system(size: 12, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8)
            }
            .foregroundColor(on ? Color(hex: 0x0A50D8) : Color(hex: 0x1C2B3F))
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(item.title)
        .accessibilityAddTraits(on ? .isSelected : [])
        .accessibilityShowsLargeContentViewer { Label { Text(item.title) } icon: { AppIcon(name: item.icon, size: 60, assetHeight: 60) } }
    }
}

/// The app's own jet bridge drawing, or a system symbol by its name. Both take the text colour around them.
struct AppIcon: View {
    var name: String
    var size: CGFloat
    var weight: Font.Weight = .regular
    var assetHeight: CGFloat

    var body: some View {
        if name == "JetBridge" {
            Image(name).resizable().scaledToFit().frame(height: assetHeight)
        } else {
            Image(systemName: name).font(.system(size: size, weight: weight))
        }
    }
}

private struct GlassCapsule: View {
    private let fill = LinearGradient(stops: [.init(color: .white.opacity(0.87), location: 0), .init(color: Color(hex: 0xE8F3FE).opacity(0.66), location: 0.58), .init(color: Color(hex: 0xD0E2F6).opacity(0.79), location: 1)], startPoint: .top, endPoint: .bottom)
    private let rim = LinearGradient(stops: [.init(color: .white.opacity(0.98), location: 0), .init(color: Color(hex: 0xF3F9FF).opacity(0.9), location: 0.6), .init(color: Color(hex: 0xA8C1E0).opacity(0.8), location: 1)], startPoint: .topLeading, endPoint: .bottomTrailing)

    var body: some View {
        ZStack {
            Capsule().fill(Color(hex: 0x7091B8).opacity(0.28)).offset(y: 5).blur(radius: 4)
            Capsule().fill(fill)
            Capsule().inset(by: 2).stroke(Color.white.opacity(0.8), lineWidth: 0.8)
            Capsule().strokeBorder(rim, lineWidth: 1.6)
        }
    }
}

private struct GlassLens: View {
    private let fill = RadialGradient(stops: [.init(color: .white, location: 0), .init(color: Color(hex: 0xE9F5FF).opacity(0.96), location: 0.33), .init(color: Color(hex: 0xC8E1FC).opacity(0.9), location: 0.75), .init(color: Color(hex: 0xA6C7EE).opacity(0.95), location: 1)], center: UnitPoint(x: 0.35, y: 0.16), startRadius: 0, endRadius: 74)
    private let rim = LinearGradient(colors: [.white, Color(hex: 0xD6EAFE).opacity(0.9), Color(hex: 0x8EB5E0).opacity(0.96)], startPoint: .topLeading, endPoint: .bottomTrailing)

    var body: some View {
        ZStack {
            Circle().fill(Color(hex: 0x6E96C1).opacity(0.27)).offset(y: 5).blur(radius: 3.3)
            Circle().fill(fill)
            Circle().inset(by: 2.2).stroke(Color.white.opacity(0.75), lineWidth: 0.85)
            Circle().inset(by: 7).trim(from: 0.52, to: 0.76).stroke(Color.white.opacity(0.8), style: StrokeStyle(lineWidth: 1.5, lineCap: .round))
            Circle().strokeBorder(rim, lineWidth: 1.7)
        }
        .accessibilityHidden(true)
    }
}
