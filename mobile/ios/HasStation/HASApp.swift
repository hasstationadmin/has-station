import SwiftUI

@main
struct HASApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @StateObject private var session = Session()
    var body: some Scene {
        WindowGroup { RootView().environmentObject(session).tint(.brand).preferredColorScheme(.light) }
    }
}

struct RootView: View {
    @EnvironmentObject private var session: Session
    @Environment(\.scenePhase) private var phase

    var body: some View {
        Group {
            switch session.stage {
            case .starting:
                ZStack { PageBackground(); Image("Logo").resizable().scaledToFit().frame(width: 200) }
            case .signIn, .verify: LoginView()
            case .signedIn:
                #if DEBUG
                if DemoPage.names.contains(Demo.step) { DemoPage() } else { MainTabs() }
                #else
                MainTabs()
                #endif
            }
        }
        .overlay { UpdateCard() }
        .background(TouchWatcher { session.touched() })
        .task { await session.start() }
        .task { await UpdateNotice.shared.check() }
        .onOpenURL { session.open($0) }
        .sheet(item: $session.link) { LinkSheet(link: $0) }
        .onChange(of: phase) { now in if now == .active { Task { await session.check(); await Push.shared.resumed(); await UpdateNotice.shared.check() } } }
    }
}

enum AppTab: String { case home, organization, pbb, workspace, profile }

struct MainTabs: View {
    @EnvironmentObject private var session: Session
    @ObservedObject private var push = Push.shared
    @State private var tab = AppTab.home
    /// Tapping the current tab again goes back to its first page.
    @State private var restarts: [AppTab: Int] = [:]
    /// Emergency contact opens on top of Home, from its tile.
    @State private var showEmergency = false
    /// Workspace is to open Request: from Home or a notification, perhaps before the person's access has loaded.
    @State private var wantsRequest = false

    private var items: [TabItem<AppTab>] {
        var list = [TabItem(tag: AppTab.home, title: "Home", icon: "house.fill")]
        if session.access.organization.body.canAccess.bool { list.append(TabItem(tag: .organization, title: "Organization", icon: "person.3.fill")) }
        if session.canUsePBB { list.append(TabItem(tag: .pbb, title: "Jet Bridge", icon: "JetBridge", picture: "PlatinumPage")) }
        list.append(TabItem(tag: .workspace, title: "Workspace", icon: "square.grid.2x2.fill"))
        list.append(TabItem(tag: .profile, title: "Profile", icon: "person.crop.circle.fill"))
        return list
    }

    var body: some View {
        content
            .id(session.previewTitle)
            .safeAreaInset(edge: .top, spacing: 0) { if session.previewing { PreviewBanner() } }
            .sheet(isPresented: $push.asking) { NotificationQuestion() }
    }

    @ViewBuilder private var content: some View {
        if session.qaOnly { QAOnlyTabs() }
        else if let reply = session.profileReply, reply.state != "ready", reply.state != "external" {
            LinkAccountView(accounts: reply.accounts ?? [reply.profile].compactMap { profile in
                guard let station = profile?.station, let account = profile?.account else { return nil }
                return Workspace(station: station, account: account)
            })
        } else {
            GlassTabs(selection: $tab, items: items) { again in
                if again == .home { showEmergency = false } else if again == .workspace || again == .organization { restarts[again, default: 0] += 1 }
            } page: { page in
                switch page {
                case .home: HomeView(tab: $tab, showEmergency: $showEmergency, openRequest: openRequest)
                case .pbb: PBBView()
                case .workspace: WorkspaceView(wantsRequest: $wantsRequest).id(restarts[.workspace, default: 0])
                case .organization: NavigationStack { OrganizationView(isTab: true) }.id(restarts[.organization, default: 0])
                case .profile: ProfileView()
                }
            }
            .onReceive(Push.shared.$tapped) { url in
                guard let url else { return }
                if url == "/has-pbb.html", session.canUsePBB { tab = .pbb }
                else if url.hasPrefix("/has-form") { openRequest() } else { tab = .home }
                Task { Push.shared.tapped = nil }
            }
            .environment(\.openProfile, { tab = .profile })
            .task(id: "\(session.profileReply?.state ?? "")|\(session.workspace?.label ?? "")") { await session.loadAccess() }
            #if DEBUG
            .onAppear { if Demo.step == "epn" { showEmergency = true } }
            // Opens Workspace the way a person does: some time after Home and the other tabs came up.
            .task { if Demo.step == "tabs" { try? await Task.sleep(nanoseconds: 6_000_000_000); tab = .workspace } }
            .onAppear { if let name = Demo.screen, let start = AppTab(rawValue: name) { tab = start } }
            .onChange(of: session.report) { _ in if let name = Demo.screen, let start = AppTab(rawValue: name) { tab = start } }
            #endif
        }
    }

    private func openRequest() {
        wantsRequest = true
        tab = .workspace
    }
}

private struct OpenProfileKey: EnvironmentKey { static let defaultValue: () -> Void = {} }

extension EnvironmentValues {
    /// Goes to the Profile tab.
    var openProfile: () -> Void {
        get { self[OpenProfileKey.self] }
        set { self[OpenProfileKey.self] = newValue }
    }
}

/// The person's picture at the top right of every tab.
struct ProfileButton: View {
    @EnvironmentObject private var session: Session
    @Environment(\.openProfile) private var openProfile
    var size: CGFloat = 44

    var body: some View {
        Button(action: openProfile) { Avatar(profile: session.profile, size: size) }.buttonStyle(.plain).accessibilityLabel("Open profile")
    }
}

extension Session {
    var canUsePBB: Bool { profileReply?.state == "ready" && profile?.homeModules?["pbb"] != false && previewRole?.pbb(workspace) != false }
    var canConfigure: Bool { pbbAccess.canConfigure.bool && workspace != nil && previewRole?.pbb(workspace) != false }
    /// Modify Flights can be granted without the rest of Config.
    var canModifyFlights: Bool { canConfigure || (pbbAccess.canModifyFlights.bool && workspace != nil && previewRole?.pbb(workspace) != false) }
    var canUseDashboard: Bool { pbbAccess.dashboard.bool && previewRole?.dashboard != false }
    var canUseRequest: Bool { profileReply?.state == "ready" && profile?.canViewForm != false && previewRole?.request(workspace) != false }
    /// Emergency contact is for Lead and above. CSA is the older name of Agent.
    var canUseEPN: Bool { report?.canEpn == true && !["", "Agent", "CSA"].contains(previewRole?.name ?? profile?.position ?? "") && previewRole?.checklist(workspace) != false }
}

/// An account that may only read the QA pages.
private struct QAOnlyTabs: View {
    @EnvironmentObject private var session: Session
    @State private var access = JSON()
    @State private var tab = "security"

    private var items: [TabItem<String>] {
        var list: [TabItem<String>] = []
        if access.canView.bool { list.append(TabItem(tag: "pbb", title: "PBB", icon: "checkmark.seal.fill")) }
        if access.canViewFlightSchedule.bool { list.append(TabItem(tag: "flights", title: "Flights", icon: "airplane.departure")) }
        list.append(TabItem(tag: "security", title: "Security", icon: "lock.fill"))
        return list
    }

    var body: some View {
        GlassTabs(selection: $tab, items: items) { _ in } page: { name in
            switch name {
            case "pbb": page { CoverageView(qa: true) }
            case "flights": page { FlightScheduleView() }
            default: NavigationStack { SecurityView() }
            }
        }
        .task {
            access = (try? await API.shared.load("/has-pbb-api/dashboard/qa-access")) ?? JSON()
            tab = items.first?.tag ?? "security"
        }
    }

    private func page<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        NavigationStack { content().toolbar { ToolbarItem(placement: .navigationBarLeading) { Button("Sign out") { Task { await session.signOut() } } } } }
    }
}

/// First sign-in: the employee chooses the main account they belong to.
struct LinkAccountView: View {
    @EnvironmentObject private var session: Session
    var accounts: [Workspace]
    @State private var chosen: Workspace?
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Select your main account").font(.title2.bold()).foregroundColor(.navy)
                Picker("Main account", selection: $chosen) {
                    Text("Select Account").tag(Workspace?.none)
                    ForEach(accounts, id: \.self) { Text($0.label).tag(Workspace?.some($0)) }
                }
                Notice(text: problem, error: true)
                Button("Continue") {
                    guard let chosen else { return }
                    busy = true
                    Task {
                        do { try await session.link(to: chosen) } catch { problem = error.localizedDescription }
                        busy = false
                    }
                }
                .buttonStyle(FilledButton()).disabled(chosen == nil || busy)
                Button("Sign out") { Task { await session.signOut() } }.frame(maxWidth: .infinity, minHeight: 44)
            }
            .card().padding(16)
        }
        .background(PageBackground())
    }
}
