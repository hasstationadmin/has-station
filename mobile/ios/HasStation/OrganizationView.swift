import SwiftUI
import JavaScriptCore

/// Reporting lines follow the website's own rules: organization-model.js is copied into the app at build time.
private enum ReportingRules {
    private static let context: JSContext? = {
        guard let context = JSContext() else { return nil }
        for name in ["employee-positions", "employee-account-groups", "organization-model"] {
            guard let url = Bundle.main.url(forResource: name, withExtension: "js", subdirectory: "Site"), let source = try? String(contentsOf: url, encoding: .utf8) else { return nil }
            context.evaluateScript(source)
        }
        context.evaluateScript("""
        function chart(text, workspaceText) {
          const people = JSON.parse(text), workspace = JSON.parse(workspaceText), model = organizationModel;
          const local = people.filter(row => row.stationOnly ? row.station === workspace.station : model.sameScope(row, workspace) || employeeAccountGroups.memberships(row).some(value => model.sameScope(value, workspace)));
          const projected = model.forWorkspace(local, workspace), rows = projected.filter(row => !row.stationOnly && model.sameScope(row, workspace)), ids = new Set(rows.map(row => row.id));
          for (let index = 0; index < rows.length; index++) for (const manager of model.reportingManagers(rows[index], projected)) if (!ids.has(manager.id)) { ids.add(manager.id); rows.push(manager); }
          return JSON.stringify(rows.map(row => ({ id: row.id, reportsTo: row.reportsTo || '', team: model.memberTeam(row), rank: model.rank(row.position) })));
        }
        """)
        return context
    }()

    static func chart(_ people: [Any], _ scope: Workspace) -> [JSON] {
        guard let rows = try? JSONSerialization.data(withJSONObject: people), let workspace = try? JSONEncoder().encode(scope),
              let text = context?.objectForKeyedSubscript("chart")?.call(withArguments: [String(decoding: rows, as: UTF8.self), String(decoding: workspace, as: UTF8.self)])?.toString(),
              let list = try? JSONSerialization.jsonObject(with: Data(text.utf8)) else { return [] }
        return JSON(list).list
    }
}

/// One person, or a team of people with the same title who share their reports.
private struct ChartNode: Identifiable {
    var id: String
    var people: [JSON]
    var children: [ChartNode]

    var reports: [JSON] { children.flatMap(\.people) }

    /// The nodes from this one down to the wanted one.
    func trail(where wanted: (ChartNode) -> Bool) -> [ChartNode]? {
        if wanted(self) { return [self] }
        for child in children { if let rest = child.trail(where: wanted) { return [self] + rest } }
        return nil
    }
}

private func reportCount(_ count: Int) -> String { "\(count) direct report\(count == 1 ? "" : "s")" }
private func displayName(_ person: JSON) -> String {
    let name = JSON.first(person.nickname, person.name)
    return name.isEmpty ? "Vacant" : name
}
private func portrait(_ person: JSON, _ size: CGFloat) -> Avatar {
    Avatar(profile: Profile(name: JSON.first(person.nickname, person.name), avatar: person.avatar.text), size: size)
}

/// The reporting line of one person from the top down, then the people below. Tapping someone who has reports moves the chart to them.
struct OrganizationView: View {
    /// On its own tab the page shows the person's picture, and only its own large title.
    var isTab = false
    private struct Listing: Identifiable {
        var id: String
        var title: String
        var nodes: [ChartNode]
    }

    @EnvironmentObject private var session: Session
    @Environment(\.setPagePicture) private var setPicture
    @State private var reply: JSON?
    @State private var scope: Workspace?
    @State private var nodes: [ChartNode] = []
    @State private var problem = ""
    @State private var query = ""
    @State private var searching = false
    /// The node the chart was moved to; nil shows the reader's own line.
    @State private var chosen: String?
    @State private var listing: Listing?

    /// The middle of the portraits above the fork, from the left edge of the chart.
    private let axis: CGFloat = 96

    private var scopes: [Workspace] { (reply?.accounts.list ?? []).map { Workspace(station: $0.station.text, account: $0.account.text) } }
    private var myID: String { reply?.access.employeeId.text ?? "" }

    private var trail: [ChartNode] {
        let mine = myID
        var line: [ChartNode] = []
        for root in nodes where line.isEmpty { line = root.trail { chosen == nil ? $0.people.contains { $0.id == mine } : $0.id == chosen } ?? [] }
        if line.isEmpty { line = nodes.first.map { [$0] } ?? [] }
        while let last = line.last, last.children.count == 1 { line.append(last.children[0]) }
        return line
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Organization").font(.largeTitle.bold()).foregroundColor(.navy).lineLimit(1).minimumScaleFactor(0.7).accessibilityAddTraits(.isHeader)
                    if isTab, scopes.count > 1 { accountMenu.font(.subheadline.weight(.semibold)).frame(minHeight: 32) }
                }
                Spacer()
                Button { searching.toggle(); query = "" } label: {
                    Image(systemName: searching ? "xmark" : "magnifyingglass").font(.title3.weight(.semibold)).foregroundColor(.navy)
                        .frame(width: 46, height: 46).background(Crystal(look: .neutral, radius: 23))
                }
                .buttonStyle(.plain).accessibilityLabel(searching ? "Close search" : "Search")
                if isTab { ProfileButton() }
            }
            .padding(.horizontal, 20).padding(.bottom, 6)
            if searching { SearchBox(text: $query, prompt: "Search name or title", focused: true) }
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
                    else if reply == nil { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
                    if !query.isEmpty { results } else if reply != nil { chart }
                }
                .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24)
            }
            .refreshable { await load() }
        }
        .background(PageBackground(picture: "WingPage"))
        .onAppear { setPicture("WingPage") }
        .onDisappear { setPicture(nil) }
        .navigationTitle(isTab ? "" : "Organization").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .navigationBarTrailing) { if !isTab, scopes.count > 1 { accountMenu } }
        }
        .toolbar(isTab ? .hidden : .automatic, for: .navigationBar)
        .sheet(item: $listing) { list in
            PeopleList(title: list.title, nodes: list.nodes, mine: myID) { node in
                listing = nil
                move(to: node.id)
            }
        }
        .task(id: session.workspace) { await load() }
    }

    private func move(to node: String) { withAnimation(.easeInOut(duration: 0.25)) { chosen = node } }

    private var accountMenu: some View {
        Menu {
            ForEach(scopes, id: \.self) { option in Button(option.label) { scope = option; draw() } }
        } label: {
            HStack(spacing: 5) { Text(scope?.label ?? "Account"); Image(systemName: "chevron.down").font(.caption.bold()) }.foregroundColor(.brand)
        }
    }

    // MARK: Search

    @ViewBuilder private var results: some View {
        let words = query.lowercased().split(separator: " ")
        let found = (reply?.employees.list ?? []).filter { person in
            let text = JSON.joined(person.name, person.nickname, person.position, person.station, person.account, by: " ").lowercased()
            return words.allSatisfy { text.contains($0) }
        }
        if found.isEmpty { Text("No people match your search.").foregroundColor(.muted) }
        LazyVStack(spacing: 10) { ForEach(found) { PersonRow(person: $0, mine: $0.id == myID, place: true).card(14) } }
    }

    // MARK: Chart

    @ViewBuilder private var chart: some View {
        let line = trail
        if line.isEmpty {
            Text("No employees are available in this account.").foregroundColor(.muted)
        } else {
            if chosen != nil {
                pill("Back to start", icon: "arrow.uturn.backward") { withAnimation(.easeInOut(duration: 0.25)) { chosen = nil } }
            }
            VStack(spacing: 0) {
                ForEach(Array(line.enumerated()), id: \.element.id) { place, node in
                    row(node, first: place == 0, last: place == line.count - 1 && node.children.isEmpty)
                }
                if let end = line.last, end.children.count > 1 { fork(end) }
            }
            let others = nodes.filter { $0.id != line[0].id }
            if !others.isEmpty {
                Text("Other reporting lines").font(.headline).foregroundColor(.navy).padding(.top, 10)
                LazyVStack(spacing: 10) { ForEach(others) { NodeCard(node: $0, mine: myID, open: { move(to: $0.id) }) } }
            }
        }
    }

    private func show(_ node: ChartNode) {
        listing = Listing(id: node.id, title: "\(node.reports.count) reports", nodes: node.children)
    }

    private func pill(_ title: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Image(systemName: icon)
                Text(title)
                Image(systemName: "chevron.right").font(.footnote.bold())
            }
            .font(.subheadline.weight(.semibold)).foregroundColor(.brand).padding(.horizontal, 22).frame(minHeight: 48)
            .background(Crystal(look: .neutral, radius: 24))
        }
        .buttonStyle(.plain).frame(maxWidth: .infinity)
    }

    private func stem(_ visible: Bool) -> some View {
        Capsule().fill(visible ? Color(hex: 0x2B5EAB) : Color.clear).frame(width: 1.8).frame(minHeight: 16, maxHeight: .infinity)
    }

    private func row(_ node: ChartNode, first: Bool, last: Bool) -> some View {
        let mine = node.people.first { $0.id == myID }
        let main = mine ?? node.people[0], large = mine != nil || node.id == chosen
        return HStack(spacing: 14) {
            VStack(spacing: 3) {
                stem(!first)
                portrait(main, large ? 104 : 68)
                    .padding(large ? 5 : 3)
                    .background(Circle().fill(Color.white.opacity(0.75)).shadow(color: Color(hex: 0x4E7097).opacity(0.28), radius: 7, y: 4))
                    .overlay(Circle().stroke(large ? Color(hex: 0x6FA3E0) : Color.white, lineWidth: large ? 2 : 1))
                stem(!last)
            }
            .frame(width: axis * 2 - 60)
            .padding(.leading, 30)
            VStack(alignment: .leading, spacing: 3) {
                names(node, main: main, mine: mine != nil, large: large)
                Text(main.position.text).font(.subheadline).foregroundColor(.muted)
                reports(node, below: last || node.id == trail.last?.id)
            }
            .padding(.vertical, 6)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder private func names(_ node: ChartNode, main: JSON, mine: Bool, large: Bool) -> some View {
        HStack(spacing: 8) {
            Text(displayName(main)).font(large ? .title3.bold() : .headline).foregroundColor(.navy).lineLimit(3).minimumScaleFactor(0.75)
            if mine { YouBadge() }
        }
        if node.people.count > 1 {
            // A team shares its reports: everyone in it is named.
            ForEach(node.people.filter { $0.id != main.id }) { person in
                HStack(spacing: 8) { portrait(person, 28); Text(displayName(person)).font(.subheadline.weight(.semibold)).foregroundColor(.navy).lineLimit(2).minimumScaleFactor(0.8) }
            }
        }
    }

    @ViewBuilder private func reports(_ node: ChartNode, below: Bool) -> some View {
        let count = node.reports.count
        if node.children.count > 1, !below {
            Button { show(node) } label: {
                HStack(spacing: 10) { Text(reportCount(count)); Image(systemName: "chevron.down").font(.caption.bold()).foregroundColor(.navy) }
                    .font(.subheadline.weight(.semibold)).foregroundColor(.brand).padding(.horizontal, 14).frame(height: 34)
                    .background(Crystal(look: .segment, radius: 17))
                    .frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        } else if count > 0 {
            Text(reportCount(count)).font(.footnote.weight(.semibold)).foregroundColor(.navy).padding(.horizontal, 12).frame(height: 26)
                .background(Crystal(look: .neutral, radius: 13)).padding(.top, 4)
        }
    }

    // MARK: Everyone under the line

    private struct Leaf: Identifiable {
        var node: ChartNode
        var person: JSON
        var id: String { node.id + "/" + person.id }
    }

    private func fork(_ node: ChartNode) -> some View {
        // Each member of a team is shown, and opens the people that team shares.
        let leaves = node.children.flatMap { child in child.people.map { Leaf(node: child, person: $0) } }
        return VStack(spacing: 4) {
            ForkLines(axis: axis).stroke(Color(hex: 0x2B5EAB), style: StrokeStyle(lineWidth: 1.8, lineCap: .round, lineJoin: .round)).frame(height: 44).accessibilityHidden(true)
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 0, alignment: .top), GridItem(.flexible(), spacing: 0, alignment: .top)], spacing: 18) { ForEach(leaves, content: leaf) }
        }
    }

    private func leaf(_ leaf: Leaf) -> some View {
        let node = leaf.node, person = leaf.person
        return Button { move(to: node.id) } label: {
            HStack(spacing: 10) {
                portrait(person, 58).padding(3)
                    .background(Circle().fill(Color.white.opacity(0.75)).shadow(color: Color(hex: 0x4E7097).opacity(0.26), radius: 5, y: 3))
                VStack(alignment: .leading, spacing: 2) {
                    Text(displayName(person)).font(.subheadline.bold()).foregroundColor(.navy).lineLimit(3).minimumScaleFactor(0.7)
                    if person.id == myID { YouBadge() }
                    Text(person.position.text).font(.footnote).foregroundColor(.muted)
                    if !node.children.isEmpty { Text(reportCount(node.reports.count)).font(.caption.weight(.semibold)).foregroundColor(.brand) }
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain).allowsHitTesting(!node.children.isEmpty).frame(maxWidth: .infinity)
    }

    private func load() async {
        do {
            let latest = try await API.shared.load("/organization-api")
            reply = latest
            problem = ""
            if scope == nil || !scopes.contains(scope!) { scope = scopes.first { $0 == session.workspace } ?? scopes.first }
            draw()
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func draw() {
        chosen = nil
        guard let scope, let people = reply?.employees.raw as? [Any] else { nodes = []; return }
        let byID = Dictionary((reply?.employees.list ?? []).map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let lines = ReportingRules.chart(people, scope)
        // People who share a team become one node only when someone reports to that team.
        let teams = Set(lines.map(\.reportsTo.text).filter { $0.hasPrefix("team:") })
        var node: [String: String] = [:], order: [String] = [], members: [String: [JSON]] = [:], parent: [String: String] = [:]
        for line in lines { node[line.id] = teams.contains(line.team.text) ? line.team.text : line.id }
        for line in lines.sorted(by: { $0.rank.int < $1.rank.int }) {
            guard let key = node[line.id], let person = byID[line.id] else { continue }
            if members[key] == nil { order.append(key) }
            members[key, default: []].append(person)
            let manager = line.reportsTo.text, above = node[manager] ?? manager
            if parent[key] == nil, above != key, !above.isEmpty { parent[key] = above }
        }
        var used: Set<String> = []
        func build(_ key: String) -> ChartNode? {
            guard used.insert(key).inserted, let people = members[key] else { return nil }
            return ChartNode(id: key, people: people, children: order.filter { parent[$0] == key }.compactMap(build))
        }
        nodes = order.filter { parent[$0].map { members[$0] == nil } ?? true }.compactMap(build)
        nodes += order.compactMap(build)
    }
}

/// From the portrait above down to the two portraits below.
private struct ForkLines: Shape {
    var axis: CGFloat
    func path(in rect: CGRect) -> Path {
        let left = rect.minX + 32, right = rect.midX + 32, stem = rect.minX + axis, bar = rect.midY, bend: CGFloat = 14
        var path = Path()
        for end in [left, right] {
            let side: CGFloat = end < stem ? -1 : 1
            path.move(to: CGPoint(x: stem, y: rect.minY))
            path.addLine(to: CGPoint(x: stem, y: bar - bend))
            path.addQuadCurve(to: CGPoint(x: stem + side * bend, y: bar), control: CGPoint(x: stem, y: bar))
            path.addLine(to: CGPoint(x: end - side * bend, y: bar))
            path.addQuadCurve(to: CGPoint(x: end, y: bar + bend), control: CGPoint(x: end, y: bar))
            path.addLine(to: CGPoint(x: end, y: rect.maxY))
        }
        return path
    }
}

private struct YouBadge: View {
    var body: some View {
        Text("YOU").font(.caption.bold()).foregroundColor(.white).padding(.horizontal, 10).padding(.vertical, 4).background(Color.brand, in: Capsule()).fixedSize()
    }
}

private struct PersonRow: View {
    var person: JSON
    var mine: Bool
    var place = false
    var note = ""

    var body: some View {
        HStack(spacing: 12) {
            portrait(person, 48)
            VStack(alignment: .leading, spacing: 2) {
                HStack {
                    Text(displayName(person)).font(.headline).foregroundColor(.navy).multilineTextAlignment(.leading)
                    if mine { YouBadge() }
                }
                Text(person.position.text).font(.subheadline).foregroundColor(.muted)
                if place { Text(JSON.joined(person.station, person.account)).font(.footnote).foregroundColor(.muted) }
                if !note.isEmpty { Text(note).font(.footnote.weight(.semibold)).foregroundColor(.brand) }
            }
            Spacer(minLength: 0)
        }
    }
}

/// Everyone below one person. Those with reports of their own open in the chart.
private struct PeopleList: View {
    var title: String
    var nodes: [ChartNode]
    var mine: String
    var open: (ChartNode) -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(spacing: 10) { ForEach(nodes) { NodeCard(node: $0, mine: mine, open: open) } }.padding(16)
            }
            .background(PageBackground())
            .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
    }
}

/// One person or team in a list; those with reports of their own open in the chart.
private struct NodeCard: View {
    var node: ChartNode
    var mine: String
    var open: (ChartNode) -> Void

    var body: some View {
        Button { open(node) } label: {
            HStack {
                VStack(alignment: .leading, spacing: 12) {
                    ForEach(node.people) { person in
                        PersonRow(person: person, mine: person.id == mine, note: node.children.isEmpty || person.id != node.people.last?.id ? "" : reportCount(node.reports.count))
                    }
                }
                if !node.children.isEmpty { Image(systemName: "chevron.right").foregroundColor(.muted) }
            }
            .card(14)
        }
        .buttonStyle(.plain).allowsHitTesting(!node.children.isEmpty)
    }
}
