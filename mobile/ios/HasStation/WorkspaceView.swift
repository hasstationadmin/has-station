import SwiftUI

enum WorkspacePage: String, Hashable {
    case request, flights, checklist, report, coverage, qa, schedule, people, organization, employee, admin

    var title: String {
        switch self {
        case .request: return "Request"
        case .checklist: return "Checklist"
        case .report: return "Report"
        case .coverage: return "PBB Dashboard"
        case .flights: return "Config"
        case .qa: return "QA"
        case .schedule: return "Flight Schedule"
        case .people: return "People & Access"
        case .organization: return "Organization"
        case .employee: return "Employee"
        case .admin: return "Admin"
        }
    }
    var icon: String {
        switch self {
        case .request: return "tray.full.fill"
        case .checklist: return "checklist"
        case .report: return "doc.text.fill"
        case .coverage: return "chart.pie.fill"
        case .flights: return "gearshape.fill"
        case .qa: return "checkmark.seal.fill"
        case .schedule: return "airplane.departure"
        case .people: return "person.2.fill"
        case .organization: return "person.3.fill"
        case .employee: return "person.text.rectangle.fill"
        case .admin: return "person.badge.key.fill"
        }
    }
    /// The line above a module's entries. Modules without one are a single page and open at once.
    var entriesText: String? {
        switch self {
        case .checklist: return "Safety essentials and employee forms"
        case .report: return "Weekly and monthly reports"
        case .flights: return "Employees’ PBB IDs, flights and changes by day"
        default: return nil
        }
    }
    static let groups: [(title: String, pages: [WorkspacePage])] = [
        ("Operations", [.request, .flights, .checklist, .report, .coverage, .qa, .schedule]),
        ("People", [.people, .organization, .employee]),
        ("Admin", [.admin])
    ]
}

/// A page that fills the screen: a whole module, or one entry of a module.
enum WorkspaceRoute: Hashable {
    case module(WorkspacePage)
    case checklist(category: String)
    case report(ReportKind)
    case hours
    case config(FlightConfigView.Part)
}

/// Everything that is not used many times a day: a rail of module icons, and beside it either all modules in groups
/// or the entries of the chosen module.
struct WorkspaceView: View {
    @EnvironmentObject private var session: Session
    /// Set from outside to open Request.
    @Binding var wantsRequest: Bool
    @State private var path: [WorkspaceRoute] = []
    /// The module whose entries are shown; nil shows all modules.
    @State private var open: WorkspacePage?
    /// The module used last keeps the blue outline.
    @AppStorage("workspace.last") private var last = ""

    private func allowed(_ page: WorkspacePage) -> Bool {
        let role = session.previewRole, access = session.access
        switch page {
        case .request: return session.canUseRequest
        case .checklist: return session.report?.canChecklist == true && role?.checklist(session.workspace) != false
        case .report: return session.report?.canReport == true && role?.report(nil, session.workspace) != false
        case .people: return access.hr.body.access.canViewAccount.bool && role?.admin != false
        // As on the website, only the owner sees sign-in records.
        case .admin: return access.hr.body.access.isServerOwner.bool && role?.admin != false
        case .organization: return access.organization.body.canAccess.bool
        case .employee: return access.employee.body.canAccess.bool && role == nil
        case .coverage: return session.canUseDashboard
        case .flights: return session.canConfigure
        case .qa: return access.qa.body.canView.bool && role?.qa != false
        case .schedule: return access.qa.body.canViewFlightSchedule.bool && role?.schedule != false
        }
    }

    var body: some View {
        let groups = WorkspacePage.groups.map { (title: $0.title, pages: $0.pages.filter(allowed)) }.filter { !$0.pages.isEmpty }
        let pages = groups.flatMap(\.pages)
        let shown = open.flatMap { pages.contains($0) ? $0 : nil }
        let marked = shown ?? pages.first { $0.rawValue == last } ?? pages.first
        NavigationStack(path: $path) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("HAS-STATION").font(.title.weight(.heavy)).lineLimit(1).minimumScaleFactor(0.7)
                        Text("Workspace").font(.title3.bold())
                    }
                    .foregroundColor(.navy).accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
                    Spacer()
                    if session.workspace != nil { WorkspaceMenu().padding(.horizontal, 14).background { GlassPanel(radius: 22) } }
                    ProfileButton()
                }
                HStack(alignment: .top, spacing: 10) {
                    rail(pages, marked: marked, showsAll: shown == nil)
                    ScrollView {
                        Group {
                            if let shown { WorkspaceEntries(page: shown) { path = [$0] } }
                            else { channels(groups, marked: marked) }
                        }
                        .padding(10)
                        .background { GlassPanel(radius: 22) }
                        .padding(.bottom, 16)
                    }
                }
            }
            .padding(.horizontal, 14).padding(.top, 8)
            .background(PageBackground())
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: WorkspaceRoute.self) { route in destination(route) }
        }
        .onAppear(perform: openWanted)
        .onChange(of: wantsRequest) { _ in openWanted() }
        .onChange(of: session.canUseRequest) { _ in openWanted() }
        #if DEBUG
        .onAppear {
            if Demo.step == "opened" { path = [.checklist(category: "SAFETY")] }
            else if let page = Demo.argument.flatMap(WorkspacePage.init) { choose(page) }
        }
        #endif
    }

    private func openWanted() {
        guard wantsRequest, session.canUseRequest else { return }
        wantsRequest = false
        choose(.request)
    }

    private func choose(_ page: WorkspacePage) {
        last = page.rawValue
        if page.entriesText == nil { path = [.module(page)] } else { withAnimation(.easeOut(duration: 0.2)) { open = page } }
    }

    private func rail(_ pages: [WorkspacePage], marked: WorkspacePage?, showsAll: Bool) -> some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 8) {
                if !showsAll {
                    railButton("line.3.horizontal", "All modules", marked: false) { withAnimation(.easeOut(duration: 0.2)) { open = nil } }
                }
                ForEach(pages, id: \.self) { page in
                    railButton(page.icon, page.title, marked: page == marked) { choose(page) }
                }
            }
            .padding(8)
            .background { GlassPanel(radius: 22) }
            .padding(.bottom, 16)
        }
        .frame(width: 66)
    }

    private func railButton(_ icon: String, _ title: String, marked: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 20, weight: .semibold)).foregroundColor(.brand)
                .frame(width: 50, height: 48)
                .background { GlassPanel(radius: 14, marked: marked) }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
        .accessibilityAddTraits(marked ? .isSelected : [])
    }

    private func channels(_ groups: [(title: String, pages: [WorkspacePage])], marked: WorkspacePage?) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(groups, id: \.title) { group in
                Text(group.title.uppercased()).font(.caption.bold()).tracking(1).foregroundColor(.muted)
                    .padding(.leading, 8).padding(.top, group.title == groups.first?.title ? 4 : 12)
                    .accessibilityAddTraits(.isHeader)
                ForEach(group.pages, id: \.self) { page in
                    WorkspaceRow(title: page.title, icon: page.icon, marked: page == marked) { choose(page) }
                }
            }
            if groups.isEmpty {
                if session.access.exists, session.pbbAccess.exists, session.report != nil { Notice(text: "Nothing is available for this account.").padding(8) }
                else { ProgressView().frame(maxWidth: .infinity, minHeight: 160) }
            }
        }
    }

    @ViewBuilder private func destination(_ route: WorkspaceRoute) -> some View {
        switch route {
        case .module(let page): module(page).modifier(WorkspaceCrumb(title: page.title))
        case .checklist(let category): ChecklistView(category: category).modifier(WorkspaceCrumb(title: "Checklist"))
        case .report(let kind): WorkspaceReport(kind: kind).modifier(WorkspaceCrumb(parent: "Report", title: kind == .rechargeable ? "Rechargeable" : kind.short))
        case .hours: ReportStatisticsView().modifier(WorkspaceCrumb(parent: "Report", title: "Hours statistics"))
        // Config adds its own bar, which gives way to Cancel while there are unsaved changes.
        case .config(let part): if let scope = session.workspace { FlightConfigView(scope: scope, inWorkspace: true, part: part) }
        }
    }

    @ViewBuilder private func module(_ page: WorkspacePage) -> some View {
        switch page {
        case .request: RequestView()
        case .coverage: CoverageView(qa: false)
        case .qa: CoverageView(qa: true)
        case .schedule: FlightScheduleView()
        case .people: PeopleAccessView()
        case .organization: OrganizationView()
        case .employee: EmployeeView()
        case .admin: AdminView()
        // These open through their entries.
        case .checklist, .report, .flights: EmptyView()
        }
    }
}

/// A chosen module beside the rail: its name and the parts it is made of.
private struct WorkspaceEntries: View {
    @EnvironmentObject private var session: Session
    var page: WorkspacePage
    var show: (WorkspaceRoute) -> Void
    @State private var entries: [Entry]?
    @State private var problem = ""

    private struct Entry: Identifiable {
        var title: String
        var icon: String
        var route: WorkspaceRoute
        var id: WorkspaceRoute { route }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 4) {
                Text(page.title).font(.title2.weight(.heavy)).foregroundColor(.navy).accessibilityAddTraits(.isHeader)
                Text(page.entriesText ?? "").font(.subheadline).foregroundColor(.muted)
            }
            .padding(8)
            if let entries {
                ForEach(entries) { entry in WorkspaceRow(title: entry.title, icon: entry.icon, tall: true) { show(entry.route) } }
                if entries.isEmpty { Notice(text: "Nothing is available for this account.").padding(8) }
            } else if problem.isEmpty { ProgressView().frame(maxWidth: .infinity, minHeight: 120) }
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
        }
        .task(id: "\(page.rawValue)|\(session.workspace?.label ?? "")") { entries = nil; await load() }
    }

    private func load() async {
        problem = ""
        do {
            let found: [Entry]
            switch page {
            case .checklist:
                let names = try await API.shared.load("/has-report-api/checklist").categories.list.map(\.name.text)
                found = names.map { Entry(title: ChecklistView.title($0), icon: $0.uppercased().hasPrefix("SAFETY") ? "shield" : "doc.text", route: .checklist(category: $0)) }
            case .report:
                let context = try await API.shared.load("/has-report-api/context"), role = session.previewRole
                var list = ReportKind.groups.flatMap(\.kinds)
                    .filter { context.permissions[$0.rawValue].bool && role?.report($0 == .rechargeable ? "recharge" : $0.rawValue, session.workspace) != false }
                    .map { Entry(title: $0.title, icon: $0.icon, route: .report($0)) }
                if context.canDashboard.bool, role?.report("dashboard", session.workspace) != false { list.append(Entry(title: "Hours statistics", icon: "chart.bar.xaxis", route: .hours)) }
                found = list
            default:
                found = [Entry(title: "Employees", icon: "person.text.rectangle", route: .config(.employees)),
                         Entry(title: "Flight Config", icon: "airplane", route: .config(.flights)),
                         Entry(title: "Modify Flights", icon: "calendar", route: .config(.days))]
            }
            // Another module or account may have been chosen meanwhile.
            if !Task.isCancelled { entries = found }
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}

/// One report, once the account's report settings are known.
private struct WorkspaceReport: View {
    @EnvironmentObject private var session: Session
    var kind: ReportKind
    @State private var context: JSON?
    @State private var problem = ""

    var body: some View {
        Group {
            if let context { ReportPage(kind: kind, context: context) }
            else {
                VStack { if problem.isEmpty { ProgressView() } else { LoadProblem(text: problem) { Task { await load() } }.padding(16) } }
                    .frame(maxWidth: .infinity, maxHeight: .infinity).background(PageBackground())
            }
        }
        .task(id: session.workspace) { await load() }
    }

    private func load() async {
        problem = ""
        do { context = try await API.shared.load("/has-report-api/context") }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}

private struct WorkspaceRow: View {
    var title: String
    var icon: String
    var marked = false
    var tall = false
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon).font(.system(size: 18, weight: .semibold)).foregroundColor(.brand).frame(width: 30)
                Text(title).font(.callout.weight(.semibold)).foregroundColor(.navy).multilineTextAlignment(.leading)
                Spacer(minLength: 4)
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundColor(.muted)
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
            .frame(minHeight: tall ? 58 : 48)
            .background { GlassPanel(radius: 16, marked: marked) }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(marked ? .isSelected : [])
    }
}

/// The glass of `card()`, without its padding. The chosen item has a blue edge.
private struct GlassPanel: View {
    var radius: CGFloat
    var marked = false

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        shape.fill(LinearGradient(colors: [.white.opacity(0.86), Color(hex: 0xF3F8FF).opacity(0.7)], startPoint: .topLeading, endPoint: .bottomTrailing))
            .shadow(color: Color(hex: 0x3D6596).opacity(0.14), radius: 7, y: 3)
            .overlay(shape.strokeBorder(marked ? Color.brand : .white.opacity(0.95), lineWidth: marked ? 2 : 1))
    }
}

/// The bar of an opened page: a menu button back to the modules, and where the page belongs.
struct WorkspaceCrumb: ViewModifier {
    var parent = "Workspace"
    var title: String
    /// False while leaving would lose changes.
    var canLeave = true
    @Environment(\.dismiss) private var dismiss

    func body(content: Content) -> some View {
        content
            .navigationBarBackButtonHidden(true)
            .toolbar {
                if canLeave {
                    ToolbarItem(placement: .navigationBarLeading) {
                        Button { dismiss() } label: { Image(systemName: "line.3.horizontal").font(.body.weight(.semibold)).foregroundColor(.brand).frame(minWidth: 32, minHeight: 44) }
                            .accessibilityLabel("Back to Workspace")
                    }
                }
                // In place of the small title, which would repeat the name.
                ToolbarItem(placement: .principal) {
                    (Text(parent + " / ").foregroundColor(.muted) + Text(title).bold().foregroundColor(.navy))
                        .font(.subheadline).lineLimit(1).minimumScaleFactor(0.75)
                }
            }
            // Hiding the back button also ends the system's swipe from the left edge.
            .simultaneousGesture(DragGesture(minimumDistance: 20, coordinateSpace: .global).onEnded { drag in
                if canLeave, drag.startLocation.x < 24, drag.translation.width > 80, abs(drag.translation.height) < 60 { dismiss() }
            })
    }
}
