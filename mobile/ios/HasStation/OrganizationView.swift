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
}

struct OrganizationView: View {
    @EnvironmentObject private var session: Session
    @State private var reply: JSON?
    @State private var scope: Workspace?
    @State private var nodes: [ChartNode] = []
    @State private var problem = ""
    @State private var query = ""
    @State private var closed: Set<String> = []

    private var scopes: [Workspace] { (reply?.accounts.list ?? []).map { Workspace(station: $0.station.text, account: $0.account.text) } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
                else if reply == nil { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
                if !query.isEmpty {
                    let found = (reply?.employees.list ?? []).filter { person in
                        let text = JSON.joined(person.name, person.nickname, person.position, person.station, person.account, by: " ").lowercased()
                        return query.lowercased().split(separator: " ").allSatisfy { text.contains($0) }
                    }
                    if found.isEmpty { Text("No people match your search.").foregroundColor(.muted) }
                    LazyVStack(spacing: 10) { ForEach(found) { person($0, place: true).card(14) } }
                } else if reply != nil {
                    if nodes.isEmpty { Text("No employees are available in this account.").foregroundColor(.muted) }
                    ForEach(nodes) { branch($0, depth: 0) }
                }
            }
            .padding(16)
        }
        .searchable(text: $query, prompt: "Search name or title")
        .refreshable { await load() }
        .background(PageBackground())
        .navigationTitle("Organization")
        .toolbar {
            if scopes.count > 1 {
                Menu(scope?.label ?? "Account") {
                    ForEach(scopes, id: \.self) { option in Button(option.label) { scope = option; draw() } }
                }
            }
        }
        .task(id: session.workspace) { await load() }
    }

    private func branch(_ node: ChartNode, depth: Int) -> AnyView {
        AnyView(VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 12) {
                if node.people.count > 1 { Text((node.people[0].position.text + " team").uppercased()).font(.caption.bold()).tracking(1.5).foregroundColor(.muted) }
                ForEach(node.people) { person($0) }
                if !node.children.isEmpty {
                    let count = node.children.reduce(0) { $0 + $1.people.count }
                    Button { if closed.remove(node.id) == nil { closed.insert(node.id) } } label: {
                        Label("\(count) direct report\(count == 1 ? "" : "s")", systemImage: closed.contains(node.id) ? "chevron.right" : "chevron.down").font(.footnote.weight(.semibold)).frame(minHeight: 44)
                    }
                }
            }
            .card(14)
            if !closed.contains(node.id) { ForEach(node.children) { branch($0, depth: depth + 1) }.padding(.leading, depth < 4 ? 18 : 0) }
        })
    }

    private func person(_ row: JSON, place: Bool = false) -> some View {
        let mine = row.id == reply?.access.employeeId.text
        let name = JSON.first(row.name, row.nickname)
        return HStack(spacing: 12) {
            Avatar(profile: Profile(name: name, avatar: row.avatar.text), size: 44)
            VStack(alignment: .leading, spacing: 2) {
                HStack {
                    Text(name.isEmpty ? "Vacant" : name).font(.headline).foregroundColor(.navy)
                    if mine { Text("YOU").font(.caption2.bold()).foregroundColor(.white).padding(.horizontal, 7).padding(.vertical, 2).background(Color.brand, in: Capsule()) }
                }
                Text(row.position.text).font(.subheadline).foregroundColor(.muted)
                if place { Text(JSON.joined(row.station, row.account)).font(.footnote).foregroundColor(.muted) }
            }
            Spacer(minLength: 0)
        }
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
