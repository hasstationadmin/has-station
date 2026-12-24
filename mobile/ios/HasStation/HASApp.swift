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
        .background(TouchWatcher { session.touched() })
        .task { await session.start() }
        .onOpenURL { session.open($0) }
        .sheet(item: $session.link) { LinkSheet(link: $0) }
        .onChange(of: phase) { now in if now == .active { Task { await session.check() } } }
    }
}

enum AppTab: String { case home, pbb, epn, workspace, profile }

struct MainTabs: View {
    @EnvironmentObject private var session: Session
    @State private var tab = AppTab.home
    /// Tapping the current tab again goes back to its first page.
    @State private var restarts: [AppTab: Int] = [:]

    private var items: [TabItem<AppTab>] {
        var list = [TabItem(tag: AppTab.home, title: "Home", icon: "house.fill")]
        if session.canUseEPN { list.append(TabItem(tag: .epn, title: "EPN", icon: "light.beacon.max.fill")) }
        if session.canUsePBB { list.append(TabItem(tag: .pbb, title: "Jet Bridge", icon: "airplane.arrival")) }
        list.append(TabItem(tag: .workspace, title: "Workspace", icon: "square.grid.2x2.fill"))
        list.append(TabItem(tag: .profile, title: "Profile", icon: "person.crop.circle.fill"))
        return list
    }

    var body: some View {
        content
            .id(session.previewTitle)
            .safeAreaInset(edge: .top, spacing: 0) { if session.previewing { PreviewBanner() } }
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
                if again == .workspace || again == .profile { restarts[again, default: 0] += 1 }
            } pages: {
                HomeView(tab: $tab).glassTab(AppTab.home)
                if session.canUseEPN { EPNView().glassTab(AppTab.epn) }
                if session.canUsePBB { PBBView().glassTab(AppTab.pbb) }
                WorkspaceView(tab: $tab).id(restarts[.workspace, default: 0]).glassTab(AppTab.workspace)
                ProfileView().id(restarts[.profile, default: 0]).glassTab(AppTab.profile)
            }
            .onReceive(Push.shared.$tapped) { url in
                guard let url else { return }
                if url.hasPrefix("/has-form") { session.openPage = .request; tab = .workspace } else { tab = .home }
                Task { Push.shared.tapped = nil }
            }
            #if DEBUG
            .onAppear { if let name = Demo.screen, let start = AppTab(rawValue: name) { tab = start } }
            .onChange(of: session.report) { _ in if let name = Demo.screen, let start = AppTab(rawValue: name) { tab = start } }
            #endif
        }
    }
}

extension Session {
    var canUsePBB: Bool { profileReply?.state == "ready" && profile?.homeModules?["pbb"] != false && previewRole?.pbb(workspace) != false }
    var canUseEPN: Bool { report?.canEpn == true && previewRole?.checklist(workspace) != false }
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
        GlassTabs(selection: $tab, items: items) { _ in } pages: {
            if access.canView.bool { page { CoverageView(qa: true) }.glassTab("pbb") }
            if access.canViewFlightSchedule.bool { page { FlightScheduleView() }.glassTab("flights") }
            NavigationStack { SecurityView() }.glassTab("security")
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
