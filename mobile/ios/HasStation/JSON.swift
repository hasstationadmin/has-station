import Foundation

/// Reads loosely shaped server replies: missing or differently typed values become empty instead of failing.
@dynamicMemberLookup
struct JSON: Identifiable {
    var raw: Any?
    init(_ raw: Any? = nil) { self.raw = raw is NSNull ? nil : raw }

    subscript(dynamicMember key: String) -> JSON { self[key] }
    subscript(key: String) -> JSON { JSON((raw as? [String: Any])?[key]) }

    var exists: Bool { raw != nil }
    /// The server's own value named "exists".
    var exists_: JSON { self["exists"] }
    var list: [JSON] { (raw as? [Any] ?? []).map { JSON($0) } }
    var text: String {
        if let text = raw as? String { return text }
        if let number = raw as? NSNumber { return number.stringValue }
        return ""
    }
    var int: Int { (raw as? NSNumber)?.intValue ?? 0 }
    var bool: Bool { (raw as? NSNumber)?.boolValue ?? false }
    var id: String { self["id"].text }

    /// The first of these that is not empty.
    static func first(_ values: JSON...) -> String { values.map(\.text).first { !$0.isEmpty } ?? "" }
    static func joined(_ values: JSON..., by separator: String = " / ") -> String { values.map(\.text).filter { !$0.isEmpty }.joined(separator: separator) }

    /// A server time in Los Angeles, as the website shows it.
    var pacificTime: String {
        guard let date = ServerDate.parse(text) else { return "" }
        return Self.format.string(from: date) + " PT"
    }
    private static let format: DateFormatter = {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone(identifier: "America/Los_Angeles")
        format.dateFormat = "MMM d, yyyy h:mm a"
        return format
    }()
}

extension API {
    func load(_ path: String, body: [String: Any]? = nil, signedIn: Bool = true) async throws -> JSON {
        let reply = try await data(path, body: body, signedIn: signedIn)
        guard let object = try? JSONSerialization.jsonObject(with: reply, options: .fragmentsAllowed) else { throw APIError(message: "The server sent an unexpected reply. Please try again.") }
        return JSON(object)
    }
}
