import Foundation

/// The nickname of everyone this person can see, by full name. Checklists and reports carry only the full
/// name, which PDFs keep; on screen the nickname comes first.
@MainActor
final class Nicknames: ObservableObject {
    static let shared = Nicknames()
    @Published private var known: [String: String] = [:]

    private func key(_ name: String) -> String { name.trimmingCharacters(in: .whitespaces).lowercased() }

    func learn(_ people: [JSON]) {
        var found: [String: String] = [:], people = people.filter { !$0.name.text.isEmpty }
        // Two different people with one full name keep it, so neither shows as the other.
        let ids = Dictionary(grouping: people, by: { key($0.name.text) }).mapValues { Set($0.map(\.id)).count }
        people.removeAll { ids[key($0.name.text)] != 1 || $0.nickname.text.trimmingCharacters(in: .whitespaces).isEmpty }
        for person in people { found[key(person.name.text)] = person.nickname.text.trimmingCharacters(in: .whitespaces) }
        if found != known { known = found }
    }

    func forget() { known = [:] }
    func shown(_ name: String) -> String { known[key(name)] ?? name }
}

extension JSON {
    /// A person's name on screen: the nickname when there is one.
    @MainActor var shownName: String {
        let own = self.nickname.text.trimmingCharacters(in: .whitespaces)
        return own.isEmpty ? Nicknames.shared.shown(self.name.text) : own
    }
}
