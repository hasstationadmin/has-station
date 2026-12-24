import SwiftUI

struct TabItem<Tag: Hashable>: Identifiable, Equatable {
    var tag: Tag
    var title: String
    var icon: String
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

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                ForEach(items) { item in
                    let shown = item.tag == selection
                    if shown || opened.contains(item.tag) {
                        page(item.tag)
                            .environment(\.tabShown, shown)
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
        .background(PageBackground())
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
    private let fill = LinearGradient(colors: [Color(hex: 0xF4F9FF), Color(hex: 0xD6E7FC), Color(hex: 0xC6DCF8)], startPoint: .top, endPoint: .bottom)
    private let rim = LinearGradient(colors: [.white, Color(hex: 0xB7D2F3), .white], startPoint: .topLeading, endPoint: .bottomTrailing)

    var body: some View {
        Capsule().fill(fill)
            .overlay(Capsule().strokeBorder(rim, lineWidth: 1.5))
            .shadow(color: Color(hex: 0x2B66B8).opacity(0.22), radius: 10, y: 5)
    }
}

private struct GlassLens: View {
    private let fill = RadialGradient(colors: [Color(hex: 0xE6F2FF), Color(hex: 0xCFE4FD), Color(hex: 0xA9CDF8)], center: .center, startRadius: 8, endRadius: 44)
    private let rim = LinearGradient(colors: [.white, Color(hex: 0x7FB0EC), .white], startPoint: .topLeading, endPoint: .bottomTrailing)
    private let shine = LinearGradient(colors: [.white.opacity(0.95), .white.opacity(0)], startPoint: .top, endPoint: .bottom)

    var body: some View {
        Circle().fill(fill)
            .overlay(alignment: .top) { Ellipse().fill(shine).frame(width: 52, height: 20).padding(.top, 4).blur(radius: 2) }
            .overlay(Circle().strokeBorder(rim, lineWidth: 2))
            .shadow(color: Color(hex: 0x2B66B8).opacity(0.3), radius: 7, y: 3)
            .accessibilityHidden(true)
    }
}
