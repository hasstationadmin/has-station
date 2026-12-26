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
          return JSON.stringify(grouped(rows));
        }
        // As on the website: everyone with one title is a team, and the two supervisor titles are one team when both report to the same place.
        function grouped(rows) {
          const model = organizationModel, title = row => employeePositions.normalize(row.position), known = new Set(rows.map(row => row.id)), teams = new Map(), team = new Map();
          for (const row of rows) {
            const id = model.teamTitles.includes(title(row)) ? model.memberTeam(row) : '';
            if (!id) continue;
            if (!teams.has(id)) teams.set(id, []);
            teams.get(id).push(row); team.set(row.id, id); team.set(id, id);
          }
          const above = row => team.get(row.reportsTo) || row.reportsTo || '';
          for (const [id, seniors] of [...teams]) {
            if (title(seniors[0]) !== 'Senior Supervisor') continue;
            const other = model.supervisorGroup(seniors[0]), all = [...seniors, ...(teams.get(other) || [])], parent = above(seniors[0]);
            if (!teams.has(other) || !parent || !known.has(parent) && !teams.has(parent) || !all.every(row => above(row) === parent)) continue;
            teams.delete(id); teams.set(other, all); team.set(id, other);
            for (const row of seniors) team.set(row.id, other);
          }
          const person = row => ({ id: row.id, slot: row.membershipSlot || 0, unassigned: !!row.unassigned });
          return [...rows.filter(row => !team.has(row.id)).map(row => ({ id: row.id, parent: above(row), rank: model.rank(row.position), people: [person(row)] })),
            ...[...teams].map(([id, all]) => ({ id, parent: above(all[0]), rank: Math.min(...all.map(row => model.rank(row.position))), label: title(all[all.length - 1]).toUpperCase() + ' TEAM', people: all.map(person) }))];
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

/// Someone in the chart of the chosen account.
private struct Member: Identifiable {
    var person: JSON
    /// 1 when this is the person's 2nd account, 2 when it is the 3rd.
    var slot: Int
    var unassigned: Bool
    var id: String { person.id }
}

/// One person, or a team of people with the same title who share their reports.
private struct ChartNode {
    var id: String
    var label: String
    var people: [Member]
    var children: [ChartNode]
}

/// One level of the chart: a person, or people side by side.
private struct ChartBlock: Identifiable {
    var id: String
    var people: [Member]
    /// True when the level right above is the one these people report to.
    var joined: Bool
    /// Otherwise who they report to.
    var manager = ""
}

private func displayName(_ person: JSON) -> String {
    let name = JSON.first(person.nickname, person.name)
    return name.isEmpty ? "Vacant" : name
}
private func portrait(_ person: JSON, _ size: CGFloat) -> Avatar {
    Avatar(profile: Profile(name: JSON.first(person.nickname, person.name), avatar: person.avatar.text), size: size)
}

/// Everyone in the chosen account from the top down, along one line.
struct OrganizationView: View {
    /// On its own tab the page shows the person's picture, and only its own large title.
    var isTab = false
    @EnvironmentObject private var session: Session
    @Environment(\.setPagePicture) private var setPicture
    @State private var reply: JSON?
    @State private var scope: Workspace?
    @State private var blocks: [ChartBlock] = []
    @State private var problem = ""
    @State private var query = ""
    @State private var searching = false

    private var scopes: [Workspace] { (reply?.accounts.list ?? []).map { Workspace(station: $0.station.text, account: $0.account.text) } }
    private var myID: String { reply?.access.employeeId.text ?? "" }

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
        .task(id: session.workspace) { await load() }
    }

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

    /// Where the line runs down the page.
    private let axis: CGFloat = 96

    @ViewBuilder private var chart: some View {
        if blocks.isEmpty { Text("No employees are available in this account.").foregroundColor(.muted) }
        LazyVStack(spacing: 0) {
            ForEach(Array(blocks.enumerated()), id: \.element.id) { index, block in
                let last = index + 1 == blocks.count || !blocks[index + 1].joined
                if !block.joined, index > 0 {
                    Text(block.manager.isEmpty ? "Other reporting lines" : "Reports to \(block.manager)").font(.footnote.weight(.semibold)).foregroundColor(.muted)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 30).padding(.bottom, 12)
                }
                if block.people.count == 1 { row(block.people[0], first: !block.joined, last: last) } else { group(block, last: last) }
            }
        }
    }

    private func stem(_ visible: Bool) -> some View {
        Capsule().fill(visible ? Color(hex: 0x2B5EAB) : Color.clear).frame(width: 1.8).frame(minHeight: 16, maxHeight: .infinity)
    }

    /// One person on the line.
    private func row(_ member: Member, first: Bool, last: Bool) -> some View {
        let mine = member.id == myID
        return HStack(spacing: 14) {
            VStack(spacing: 3) {
                stem(!first)
                portrait(member.person, mine ? 104 : 68)
                    .padding(mine ? 5 : 3)
                    .background(Circle().fill(Color.white.opacity(0.75)).shadow(color: Color(hex: 0x4E7097).opacity(0.28), radius: 7, y: 4))
                    .overlay(Circle().stroke(mine ? Color(hex: 0x6FA3E0) : Color.white, lineWidth: mine ? 2 : 1))
                stem(!last)
            }
            .frame(width: axis * 2 - 60)
            .padding(.leading, 30)
            VStack(alignment: .leading, spacing: 3) {
                Text(displayName(member.person)).font(mine ? .title3.bold() : .headline).foregroundColor(.navy).lineLimit(3).minimumScaleFactor(0.75)
                Text(member.person.position.text).font(.subheadline).foregroundColor(.muted)
                badges(member)
            }
            .padding(.vertical, 6)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityElement(children: .combine)
    }

    /// Everyone on one level, two in a row. The lines come together again when others report to them.
    private func group(_ block: ChartBlock, last: Bool) -> some View {
        VStack(spacing: 4) {
            if block.joined { ForkLines(axis: axis).stroke(Color(hex: 0x2B5EAB), style: Self.line).frame(height: 44).accessibilityHidden(true) }
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 0, alignment: .top), GridItem(.flexible(), spacing: 0, alignment: .top)], spacing: 18) { ForEach(block.people, content: leaf) }
                .background {
                    // The right column's line passes the empty place beside the last person.
                    if !last, block.people.count % 2 == 1 { PassingLine().stroke(Color(hex: 0x2B5EAB), style: Self.line).accessibilityHidden(true) }
                }
            if !last { ForkLines(axis: axis, merges: true).stroke(Color(hex: 0x2B5EAB), style: Self.line).frame(height: 44).accessibilityHidden(true) }
        }
    }

    private static let line = StrokeStyle(lineWidth: 1.8, lineCap: .round, lineJoin: .round)

    private func leaf(_ member: Member) -> some View {
        HStack(spacing: 10) {
            portrait(member.person, 58).padding(3)
                .background(Circle().fill(Color.white.opacity(0.75)).shadow(color: Color(hex: 0x4E7097).opacity(0.26), radius: 5, y: 3))
            VStack(alignment: .leading, spacing: 2) {
                Text(displayName(member.person)).font(.subheadline.bold()).foregroundColor(.navy).lineLimit(3).minimumScaleFactor(0.7)
                Text(member.person.position.text).font(.footnote).foregroundColor(.muted)
                badges(member)
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private func badges(_ member: Member) -> some View {
        if member.unassigned { Text("Manager to be assigned").font(.caption).foregroundColor(.muted) }
        if member.slot > 0 {
            Text(member.slot == 1 ? "2nd Acc" : "3rd Acc").font(.caption2.bold()).foregroundColor(.white).padding(.horizontal, 8).padding(.vertical, 3)
                .background(member.slot == 1 ? Color.brand : Color(hex: 0x7A4FC9), in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                .fixedSize().padding(.top, 2).accessibilityLabel(member.slot == 1 ? "2nd account" : "3rd account")
        }
        if member.id == myID { YouBadge() }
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
        guard let scope, let people = reply?.employees.raw as? [Any] else { blocks = []; return }
        let byID = Dictionary((reply?.employees.list ?? []).map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let lines = ReportingRules.chart(people, scope).sorted { $0.rank.int < $1.rank.int }
        let known = Set(lines.map(\.id)), below = Dictionary(grouping: lines, by: \.parent.text)
        var used: Set<String> = []
        func build(_ line: JSON) -> ChartNode? {
            guard used.insert(line.id).inserted else { return nil }
            var members: [Member] = []
            for row in line.people.list {
                if let person = byID[row.id] { members.append(Member(person: person, slot: row.slot.int, unassigned: row.unassigned.bool)) }
            }
            return ChartNode(id: line.id, label: line.label.text, people: members, children: (below[line.id] ?? []).compactMap(build))
        }
        var roots = lines.filter { !known.contains($0.parent.text) }.compactMap(build)
        // Whoever a circular line leaves out.
        roots += lines.compactMap(build)

        var list: [ChartBlock] = []
        func add(_ node: ChartNode, manager: String, joined: Bool) {
            list.append(ChartBlock(id: node.id, people: node.people, joined: joined, manager: manager))
            let name = node.people.count == 1 ? displayName(node.people[0].person) : node.label.capitalized
            spread(node.children, manager: name, under: node.id)
        }
        /// People without reports stand side by side; everyone else starts a part of their own.
        func spread(_ nodes: [ChartNode], manager: String, under id: String) {
            func alone(_ node: ChartNode) -> Bool { node.children.isEmpty && node.label.isEmpty && node.people.count == 1 }
            let single = nodes.filter { alone($0) }, parts = nodes.filter { !alone($0) }
            let joins = !id.isEmpty
            if !single.isEmpty {
                let people = single.flatMap(\.people)
                list.append(ChartBlock(id: id + "/people", people: people, joined: joins, manager: manager))
            }
            for (index, part) in parts.enumerated() { add(part, manager: manager, joined: joins && single.isEmpty && index == 0) }
        }
        if let first = roots.first(where: { !$0.children.isEmpty }) {
            add(first, manager: "", joined: false)
            roots.removeAll { $0.id == first.id }
        }
        spread(roots, manager: "", under: "")
        blocks = list
    }
}

/// From the portrait above down to the two columns below, or from the columns back to the line.
private struct ForkLines: Shape {
    var axis: CGFloat
    var merges = false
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
        return merges ? path.applying(CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: rect.minY + rect.maxY)) : path
    }
}

/// Down the right column to the bottom edge, as high as one row.
private struct PassingLine: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.midX + 32, y: max(rect.minY, rect.maxY - 58)))
        path.addLine(to: CGPoint(x: rect.midX + 32, y: rect.maxY + 4))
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
            }
            Spacer(minLength: 0)
        }
    }
}
