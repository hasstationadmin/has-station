import SwiftUI

/// A page of Workspace. The raw value is also its `-demo` name.
enum WorkspacePage: String, Hashable {
    case da, wwh, rechargeable, hours, request, people, admin, employee, schedule, qa, flights, coverage

    var title: String {
        switch self {
        case .da: return "DA"
        case .wwh: return "WWH"
        case .rechargeable: return "Recharge"
        case .hours: return "Hours statistics"
        case .request: return "Request"
        case .people: return "People & Access"
        case .admin: return "Admin"
        case .employee: return "Employee"
        case .schedule: return "Flight Schedule"
        case .qa: return "PBB"
        case .flights: return "Config"
        case .coverage: return "Dashboard"
        }
    }
    var icon: String {
        switch self {
        case .da: return "airplane"
        case .wwh: return "clock"
        case .rechargeable: return "dollarsign.circle"
        case .hours: return "chart.bar.xaxis"
        case .request: return "tray.full.fill"
        case .people: return "person.2.fill"
        case .admin: return "person.badge.key.fill"
        case .employee: return "person.text.rectangle.fill"
        case .schedule: return "airplane.departure"
        case .qa: return "checkmark.seal.fill"
        case .flights: return "gearshape.fill"
        case .coverage: return "chart.pie.fill"
        }
    }
    var report: ReportKind? { ReportKind(rawValue: rawValue) }
}

/// The first level of Workspace.
enum WorkspaceGroup: String, CaseIterable {
    case report = "Report", admin = "Admin", employee = "Employee", qa = "QA", pbb = "PBB"

    var icon: String {
        switch self {
        case .report: return "doc.text.fill"
        case .admin: return "person.badge.key.fill"
        case .employee: return "person.text.rectangle.fill"
        case .qa: return "checkmark.seal.fill"
        case .pbb: return "JetBridge"
        }
    }
    var pages: [WorkspacePage] {
        switch self {
        case .report: return [.da, .wwh, .rechargeable, .hours]
        case .admin: return [.request, .people, .admin]
        case .employee: return [.employee]
        case .qa: return [.schedule, .qa]
        case .pbb: return [.flights, .coverage]
        }
    }
}

/// Everything that is not used many times a day: a rail of groups, and beside it either all groups with their pages
/// or the pages of the chosen group.
struct WorkspaceView: View {
    @EnvironmentObject private var session: Session
    /// Set from outside to open Request.
    @Binding var wantsRequest: Bool
    @State private var path: [WorkspacePage] = []
    /// The group whose pages are shown; nil shows all groups.
    @State private var open: WorkspaceGroup?
    /// The page used last keeps the blue outline.
    @AppStorage("workspace.last") private var last = ""

    private typealias Shown = (group: WorkspaceGroup, pages: [WorkspacePage])

    private func allowed(_ page: WorkspacePage) -> Bool {
        let role = session.previewRole, access = session.access
        switch page {
        case .da, .wwh, .rechargeable:
            return session.report?.permissions?[page.rawValue] == true && role?.report(page == .rechargeable ? "recharge" : page.rawValue, session.workspace) != false
        case .hours: return session.report?.canDashboard == true && role?.report("dashboard", session.workspace) != false
        case .request: return session.canUseRequest
        case .people: return access.hr.body.access.canViewAccount.bool && role?.admin != false
        // As on the website, only the owner sees sign-in records.
        case .admin: return access.hr.body.access.isServerOwner.bool && role?.admin != false
        case .employee: return access.employee.body.canAccess.bool && role == nil
        case .schedule: return access.qa.body.canViewFlightSchedule.bool && role?.schedule != false
        case .qa: return access.qa.body.canView.bool && role?.qa != false
        case .flights: return session.canConfigure
        case .coverage: return session.canUseDashboard
        }
    }

    var body: some View {
        let groups: [Shown] = WorkspaceGroup.allCases.map { ($0, $0.pages.filter(allowed)) }.filter { !$0.pages.isEmpty }
        let shown = groups.first { $0.group == open }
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
                    rail(groups, shown: shown?.group)
                    ScrollView {
                        Group {
                            if let shown { chosen(shown) } else { all(groups) }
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
            .navigationDestination(for: WorkspacePage.self) { page in destination(page) }
        }
        .onAppear(perform: openWanted)
        .onChange(of: wantsRequest) { _ in openWanted() }
        .onChange(of: session.canUseRequest) { _ in openWanted() }
        #if DEBUG
        .onAppear {
            if Demo.step == "opened" { open = .report }
            else if let page = Demo.argument.flatMap(WorkspacePage.init) { show(page) }
        }
        #endif
    }

    private func openWanted() {
        guard wantsRequest, session.canUseRequest else { return }
        wantsRequest = false
        show(.request)
    }

    private func show(_ page: WorkspacePage) {
        last = page.rawValue
        path = [page]
    }

    /// A group of one page opens that page at once.
    private func choose(_ item: Shown) {
        if item.pages.count == 1 { show(item.pages[0]) } else { withAnimation(.easeOut(duration: 0.2)) { open = item.group } }
    }

    private func rail(_ groups: [Shown], shown: WorkspaceGroup?) -> some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 8) {
                if shown != nil {
                    railButton("line.3.horizontal", "All groups", marked: false) { withAnimation(.easeOut(duration: 0.2)) { open = nil } }
                }
                ForEach(groups, id: \.group) { item in
                    railButton(item.group.icon, item.group.rawValue, marked: item.group == shown) { choose(item) }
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
            Group {
                if icon == "JetBridge" { Image(icon).renderingMode(.template).resizable().scaledToFit().frame(width: 30, height: 24) }
                else { Image(systemName: icon).font(.system(size: 20, weight: .semibold)) }
            }
            .foregroundColor(.brand)
            .frame(width: 50, height: 48)
            .background { GlassPanel(radius: 14, marked: marked) }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
        .accessibilityAddTraits(marked ? .isSelected : [])
    }

    private func all(_ groups: [Shown]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(groups, id: \.group) { item in
                Text(item.group.rawValue.uppercased()).font(.caption.bold()).tracking(1).foregroundColor(.muted)
                    .padding(.leading, 8).padding(.top, item.group == groups.first?.group ? 4 : 12)
                    .accessibilityAddTraits(.isHeader)
                ForEach(item.pages, id: \.self) { row($0) }
            }
            if groups.isEmpty {
                if session.access.exists, session.pbbAccess.exists, session.report != nil { Notice(text: "Nothing is available for this account.").padding(8) }
                else { ProgressView().frame(maxWidth: .infinity, minHeight: 160) }
            }
        }
    }

    private func chosen(_ item: Shown) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(item.group.rawValue).font(.title2.weight(.heavy)).foregroundColor(.navy).padding(8).accessibilityAddTraits(.isHeader)
            ForEach(item.pages, id: \.self) { row($0, tall: true) }
        }
    }

    private func row(_ page: WorkspacePage, tall: Bool = false) -> some View {
        WorkspaceRow(title: page.title, icon: page.icon, marked: page.rawValue == last, tall: tall) { show(page) }
    }

    @ViewBuilder private func destination(_ page: WorkspacePage) -> some View {
        // Config adds its own bar, which gives way to Cancel while there are unsaved changes.
        if page == .flights { if let scope = session.workspace { FlightConfigView(scope: scope, inWorkspace: true) } }
        else {
            let group = WorkspaceGroup.allCases.first { $0.pages.contains(page) }?.rawValue ?? ""
            content(page).modifier(WorkspaceCrumb(parent: group == page.title ? "Workspace" : group, title: page.title))
        }
    }

    @ViewBuilder private func content(_ page: WorkspacePage) -> some View {
        switch page {
        case .da, .wwh, .rechargeable: if let kind = page.report { WorkspaceReport(kind: kind) }
        case .hours: ReportStatisticsView()
        case .request: RequestView()
        case .people: PeopleAccessView()
        case .admin: AdminView()
        case .employee: EmployeeView()
        case .schedule: FlightScheduleView()
        case .qa: CoverageView(qa: true)
        case .coverage: CoverageView(qa: false)
        case .flights: EmptyView()
        }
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

/// The bar of an opened page: a menu button back to the groups, and where the page belongs.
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
