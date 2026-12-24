import SwiftUI

struct HomeView: View {
    @EnvironmentObject private var session: Session
    @Binding var tab: AppTab
    @Binding var showEmergency: Bool
    var openRequest: () -> Void
    @Environment(\.tabShown) private var shown
    @StateObject private var inbox = Inbox()
    @State private var showInbox = false
    @State private var configuring: Workspace?

    private var greeting: String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "America/Los_Angeles")!
        let hour = calendar.component(.hour, from: Date()), name = session.profile?.shortName ?? ""
        return name.isEmpty ? "Welcome" : "Good \(hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening"), \(name)"
    }

    var body: some View {
        NavigationStack {
            page
                .toolbar(.hidden, for: .navigationBar)
                .navigationDestination(isPresented: $showEmergency) { EPNView() }
        }
    }

    private var page: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Image("Logo").resizable().scaledToFit().frame(width: 92).accessibilityLabel("Hallmark Aviation Services")
                    Spacer()
                    WorkspaceMenu()
                    if session.profileReply?.state == "ready" { bell }
                    ProfileButton(size: 46)
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text(greeting).font(.title.bold()).foregroundColor(.navy)
                    Text("Let’s get started").foregroundColor(.navy)
                }
                PreviewPicker()
                if !session.profileError.isEmpty { LoadProblem(text: session.profileError) { Task { await session.loadProfile() } } }
                if session.profileReply?.state == "external" { Notice(text: "External employee account. Please use has-station.com in your browser.").card() }
                if session.canUsePBB { tile("Jet Bridge", "JetBridge", primary: true) { tab = .pbb } }
                shortcuts
            }
            .padding(20)
        }
        // Without a navigation bar a scrolled page would run under the clock.
        .clipped()
        .refreshable { await session.loadProfile(); await session.loadAccess(); await inbox.load() }
        .sheet(item: $configuring) { scope in NavigationStack { FlightConfigView(scope: scope, inSheet: true) } }
        .task(id: "\(session.profileReply?.state ?? "")|\(shown)") { if shown, session.profileReply?.state == "ready" { await inbox.load() } }
        .sheet(isPresented: $showInbox) { NotificationsView(inbox: inbox, openRequests: openRequest) }
        .background(PageBackground())
    }

    private var bell: some View {
        let count = inbox.unread + inbox.waiting
        return Button { showInbox = true } label: {
            Image(systemName: "bell.fill").font(.title3).foregroundColor(.navy).frame(width: 44, height: 44)
                .overlay(alignment: .topTrailing) {
                    if count > 0 { Text(count > 99 ? "99+" : "\(count)").font(.caption2.bold()).foregroundColor(.white).padding(.horizontal, 5).frame(minWidth: 18, minHeight: 18).background(Color.bad, in: Capsule()) }
                }
        }
        .accessibilityLabel(count > 0 ? "Notifications, \(count) new" : "Notifications")
    }

    /// Request, Config and Emergency contact in one row, each only for those who may open it.
    @ViewBuilder private var shortcuts: some View {
        if session.canUseRequest || session.canConfigure || session.canUseEPN {
            HStack(spacing: 10) {
                if session.canUseRequest { small("Request", "tray.full.fill", action: openRequest) }
                if session.canConfigure { small("Config", "gearshape.fill") { configuring = session.workspace } }
                if session.canUseEPN { small("Emergency contact", "light.beacon.max.fill", tint: .bad) { showEmergency = true } }
            }
            .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func small(_ title: String, _ icon: String, tint: Color = .brand, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 10) {
                Image(systemName: icon).font(.system(size: 26)).foregroundColor(tint).frame(height: 32)
                Text(title).font(.subheadline.weight(.semibold)).foregroundColor(.navy).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.75)
                    .frame(minHeight: 38)
            }
            .padding(.horizontal, 6).padding(.vertical, 14)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .modifier(Card(padding: 0))
        }
        .buttonStyle(.plain)
    }

    private func tile(_ title: String, _ icon: String, primary: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 12) {
                AppIcon(name: icon, size: 30, assetHeight: 46).foregroundColor(primary ? .white : .brand)
                Text(title).font(.headline).foregroundColor(primary ? .white : .navy).multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity, minHeight: 122)
            .background { if primary { NavyPlate(radius: 22) } else { Color.clear.modifier(Card(padding: 0)) } }
        }
        .buttonStyle(.plain)
    }
}

/// Chooses the account that Emergency contacts and Checklist show.
struct WorkspaceMenu: View {
    @EnvironmentObject private var session: Session
    var body: some View {
        if let current = session.workspace {
            if session.workspaces.count > 1 {
                Menu {
                    ForEach(session.workspaces, id: \.self) { option in
                        Button { Task { await session.choose(option) } } label: {
                            if option == current { Label(option.label, systemImage: "checkmark") } else { Text(option.label) }
                        }
                    }
                } label: {
                    HStack(spacing: 4) { Text(current.label); Image(systemName: "chevron.down").font(.caption2) }.font(.subheadline.weight(.semibold)).frame(minHeight: 44)
                }
                .accessibilityLabel("Switch account, \(current.label)")
            } else { Text(current.label).font(.subheadline).foregroundColor(.navy) }
        }
    }
}
