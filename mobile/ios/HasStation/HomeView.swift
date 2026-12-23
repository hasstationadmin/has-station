import SwiftUI

struct HomeView: View {
    @EnvironmentObject private var session: Session
    @Binding var tab: AppTab
    @StateObject private var inbox = Inbox()
    @State private var showInbox = false

    private var greeting: String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "America/Los_Angeles")!
        let hour = calendar.component(.hour, from: Date()), name = session.profile?.shortName ?? ""
        return name.isEmpty ? "Welcome" : "Good \(hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening"), \(name)"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                HStack {
                    Image("Logo").resizable().scaledToFit().frame(width: 92).accessibilityLabel("Hallmark Aviation Services")
                    Spacer()
                    WorkspaceMenu()
                    if session.profileReply?.state == "ready" { bell }
                    Button { tab = .profile } label: { Avatar(profile: session.profile, size: 46) }.accessibilityLabel("Open profile")
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text(greeting).font(.title.bold()).foregroundColor(.navy)
                    Text("Let’s get started").foregroundColor(.navy)
                }
                PreviewPicker()
                if !session.profileError.isEmpty { LoadProblem(text: session.profileError) { Task { await session.loadProfile() } } }
                if session.profileReply?.state == "external" { Notice(text: "External employee account. Please use has-station.com in your browser.").card() }
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 14), GridItem(.flexible())], spacing: 14) {
                    if session.canUsePBB { tile("Jet Bridge", "airplane.arrival", .pbb, primary: true) }
                    if session.canUseEPN { tile("Emergency contacts", "light.beacon.max.fill", .epn, tint: .bad) }
                    if session.profileReply?.state == "ready" { tile("Workspace", "square.grid.2x2.fill", .workspace) }
                    tile("Profile", "person.crop.circle", .profile)
                }
            }
            .padding(20)
        }
        .refreshable { await session.loadProfile(); await inbox.load() }
        .task(id: session.profileReply?.state) { if session.profileReply?.state == "ready" { await inbox.load() } }
        .sheet(isPresented: $showInbox) { NotificationsView(inbox: inbox) { session.openPage = .request; tab = .workspace } }
        .background(alignment: .bottom) {
            SiteImage(name: "hero-globe-north-america-mobile-v1.webp", folder: "/assets/").frame(maxWidth: .infinity).opacity(0.9)
                .mask(LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .center)).accessibilityHidden(true)
        }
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

    private func tile(_ title: String, _ icon: String, _ target: AppTab, primary: Bool = false, tint: Color = .brand) -> some View {
        Button { tab = target } label: {
            VStack(spacing: 12) {
                Image(systemName: icon).font(.system(size: 30)).foregroundColor(primary ? .white : tint)
                Text(title).font(.headline).foregroundColor(primary ? .white : .navy).multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity, minHeight: 122)
            .background(
                LinearGradient(colors: primary ? [Color(hex: 0x55BDEB), Color(hex: 0x0B7FD6)] : [.white, Color(hex: 0xEEF5FE)], startPoint: .topLeading, endPoint: .bottomTrailing),
                in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .shadow(color: Color.navy.opacity(0.08), radius: 10, y: 4)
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

enum WorkspacePage: String, Hashable { case checklist, report, request, organization, employee, coverage, flights, qa, schedule, admin }

/// Everything that is not used many times a day, one tap further away.
struct WorkspaceView: View {
    @EnvironmentObject private var session: Session
    @Binding var tab: AppTab
    @State private var path: [WorkspacePage] = []
    /// Which pages this person may open, as the website's menu asks it.
    @State private var access = JSON()
    @State private var pbb = JSON()

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(spacing: 14) {
                    let role = session.previewRole
                    if session.report?.canChecklist == true, role?.checklist(session.workspace) != false { link(.checklist, "Checklist", "Safety essentials and employee forms", "checklist") }
                    if session.report?.canReport == true, role?.report(nil, session.workspace) != false { link(.report, "Report", "Weekly & monthly, general, safety and HR", "doc.text.fill") }
                    if session.profileReply?.state == "ready", session.profile?.canViewForm != false, role?.request(session.workspace) != false { link(.request, "Request", "New access, account recovery and approvals", "tray.full.fill") }
                    if access.organization.body.canAccess.bool { link(.organization, "Organization", "Reporting lines by account", "person.3.fill") }
                    if access.employee.body.canAccess.bool, role == nil { link(.employee, "Employee", "Profiles, PBB settings and accounts", "person.text.rectangle.fill") }
                    if pbb.dashboard.bool, role?.dashboard != false { link(.coverage, "PBB Dashboard", "Jet Bridge checklist coverage", "chart.pie.fill") }
                    if pbb.canConfigure.bool, session.workspace != nil, role?.pbb(session.workspace) != false { link(.flights, "Flight Configuration", "Flights, times and operating days", "calendar") }
                    if access.qa.body.canView.bool, role?.qa != false { link(.qa, "QA", "Coverage for every account you audit", "checkmark.seal.fill") }
                    if access.qa.body.canViewFlightSchedule.bool, role?.schedule != false { link(.schedule, "Flight Schedule", "Configured flights by station", "airplane.departure") }
                    if access.hr.body.access.canViewAccount.bool, role?.admin != false { link(.admin, "Admin", "Accounts, permissions, sign-in help and reminders", "person.badge.key.fill") }
                }
                .padding(16)
            }
            .background(PageBackground())
            .navigationTitle("Workspace")
            .toolbar { WorkspaceMenu() }
            .navigationDestination(for: WorkspacePage.self) { page in
                switch page {
                case .checklist: ChecklistView(tab: $tab)
                case .report: ReportView()
                case .request: RequestView()
                case .organization: OrganizationView()
                case .employee: EmployeeView()
                case .coverage: CoverageView(qa: false)
                case .flights: if let scope = session.workspace { FlightConfigView(scope: scope) }
                case .qa: CoverageView(qa: true)
                case .schedule: FlightScheduleView()
                case .admin: AdminView()
                }
            }
        }
        .task(id: "\(session.profileReply?.state ?? "")|\(session.workspace?.label ?? "")") {
            async let menu = try? API.shared.load("/navigation-api/access?qa=1")
            async let context = try? API.shared.load("/has-pbb-api/context")
            let (first, second) = await (menu, context)
            guard !Task.isCancelled else { return }
            access = first ?? access
            pbb = second ?? JSON()
        }
        .onAppear(perform: openRequested)
        .onChange(of: session.openPage) { _ in openRequested() }
        #if DEBUG
        .onAppear { if let page = Demo.argument.flatMap(WorkspacePage.init) { path = [page] } }
        #endif
    }

    private func openRequested() {
        guard let page = session.openPage else { return }
        path = [page]
        session.openPage = nil
    }

    private func link(_ page: WorkspacePage, _ title: String, _ text: String, _ icon: String) -> some View {
        NavigationLink(value: page) {
            HStack(spacing: 16) {
                Image(systemName: icon).font(.title2).foregroundColor(.brand).frame(width: 36)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(.headline).foregroundColor(.navy)
                    Text(text).font(.footnote).foregroundColor(.muted).multilineTextAlignment(.leading)
                }
                Spacer()
                Image(systemName: "chevron.right").foregroundColor(.muted)
            }
            .card(16)
        }
        .buttonStyle(.plain)
    }
}
