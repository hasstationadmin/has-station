import Foundation

/// The pages an email from HAS-Station opens. The secret part of each link stays after the #, so it never reaches a server log.
enum SiteLink: Identifiable, Equatable {
    case password(code: String)
    case verify(password: String, verification: String)
    case setup
    case resetPasskeys(token: String)
    case help
    case privacy

    var id: String {
        switch self {
        case .password: return "password"
        case .verify: return "verify"
        case .setup: return "setup"
        case .resetPasskeys: return "passkeys"
        case .help: return "help"
        case .privacy: return "privacy"
        }
    }

    init?(_ url: URL) {
        guard let host = url.host?.lowercased(), url.scheme == "https" else { return nil }
        let fragment = Self.fields(URLComponents(url: url, resolvingAgainstBaseURL: false)?.percentEncodedFragment)
        // Google's own form of the password link.
        if host == "has-station.firebaseapp.com", url.path == "/__/auth/action" {
            let query = Self.fields(URLComponents(url: url, resolvingAgainstBaseURL: false)?.percentEncodedQuery)
            guard query["mode"] == "resetPassword", let code = Self.usable(query["oobCode"]) else { return nil }
            self = .password(code: code)
            return
        }
        guard host == "has-station.com" || host == "www.has-station.com" else { return nil }
        switch url.path.hasSuffix(".html") ? String(url.path.dropLast(5)) : url.path {
        case "/reset-password":
            guard let code = Self.usable(fragment["oobCode"]) else { return nil }
            self = .password(code: code)
        case "/verify-email":
            guard let password = Self.code(in: fragment["setup"]), let verification = Self.code(in: fragment["verification"]) else { return nil }
            self = .verify(password: password, verification: verification)
        case "/setup": self = .setup
        case "/cant-login":
            if let token = Self.usable(fragment["passkey-reset"]) { self = .resetPasskeys(token: token) } else { self = .help }
        case "/privacy": self = .privacy
        default: return nil
        }
    }

    private static func usable(_ value: String?) -> String? { value.flatMap { $0.isEmpty || $0.count > 2048 ? nil : $0 } }

    /// The code inside a link that is itself a value of another link.
    private static func code(in link: String?) -> String? {
        guard let link, let parts = URLComponents(string: link) else { return nil }
        return usable(fields(parts.percentEncodedQuery)["oobCode"]) ?? usable(fields(parts.percentEncodedFragment)["oobCode"])
    }

    /// Reads a=1&b=2 the way browsers do.
    private static func fields(_ text: String?) -> [String: String] {
        var values: [String: String] = [:]
        for pair in (text ?? "").split(separator: "&") {
            let parts = pair.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false).map { String($0).replacingOccurrences(of: "+", with: " ").removingPercentEncoding ?? "" }
            if parts.count == 2, values[parts[0]] == nil { values[parts[0]] = parts[1] }
        }
        return values
    }
}

struct PasswordRule: Identifiable {
    var id: String { label }
    var label: String
    var test: (String) -> Bool

    /// The sign-in service's current password policy, in words.
    static func list(_ policy: JSON) -> [PasswordRule] {
        let options = policy.enforcementState.text == "ENFORCE" ? policy.customStrengthOptions : JSON()
        let least = max(options.minPasswordLength.int, 6), most = options.maxPasswordLength.int > 0 ? options.maxPasswordLength.int : 4096
        var rules = [PasswordRule(label: "At least \(least) characters.") { $0.utf16.count >= least }, PasswordRule(label: "No more than \(most) characters.") { $0.utf16.count <= most }]
        if options.containsLowercaseCharacter.bool { rules.append(PasswordRule(label: "Include a lowercase letter (a–z).") { $0.contains { ("a"..."z").contains($0) } }) }
        if options.containsUppercaseCharacter.bool { rules.append(PasswordRule(label: "Include an uppercase letter (A–Z).") { $0.contains { ("A"..."Z").contains($0) } }) }
        if options.containsNumericCharacter.bool { rules.append(PasswordRule(label: "Include a number (0–9).") { $0.contains { ("0"..."9").contains($0) } }) }
        if options.containsNonAlphanumericCharacter.bool {
            let symbols = policy.allowedNonAlphanumericCharacters.list.map(\.text)
            rules.append(PasswordRule(label: "Include a special character, such as \(symbols.prefix(8).joined(separator: " ")).") { $0.contains { symbols.contains(String($0)) } })
        }
        return rules
    }
}

/// One paragraph, heading, list item or table row of the website's privacy notice.
struct NoticeBlock: Equatable {
    enum Kind: Equatable { case title, heading, text, bullet, row }
    var kind: Kind
    /// Markdown: only bold and links are used.
    var parts: [String]

    static func read(_ html: String) -> [NoticeBlock] {
        guard let start = html.range(of: "<article"), let end = html.range(of: "</article>") else { return [] }
        var page = String(html[start.lowerBound..<end.lowerBound])
        for (from, to) in [("(?s)<nav.*?</nav>", ""), ("(?s)<thead.*?</thead>", ""), ("(?s)<!--.*?-->", "")] { page = page.replacingOccurrences(of: from, with: to, options: .regularExpression) }
        guard let pattern = try? NSRegularExpression(pattern: "<(h1|h2|p|li|tr)\\b[^>]*>(.*?)</\\1>", options: [.dotMatchesLineSeparators]) else { return [] }
        let source = page as NSString
        return pattern.matches(in: page, range: NSRange(location: 0, length: source.length)).compactMap { match in
            let inside = source.substring(with: match.range(at: 2))
            switch source.substring(with: match.range(at: 1)) {
            case "h1": return NoticeBlock(kind: .title, parts: [plain(inside)])
            case "h2": return NoticeBlock(kind: .heading, parts: [plain(inside)])
            case "li": return NoticeBlock(kind: .bullet, parts: [plain(inside)])
            case "tr": return NoticeBlock(kind: .row, parts: inside.components(separatedBy: "</td>").map(plain).filter { !$0.isEmpty })
            default: return NoticeBlock(kind: .text, parts: [plain(inside)])
            }
        }
    }

    private static func plain(_ html: String) -> String {
        var text = html.replacingOccurrences(of: "[*_\\[\\]`~\\\\]", with: "\\\\$0", options: .regularExpression)
        for (from, to) in [("\\s*</?strong>\\s*(?=[,.:;])", "**"), ("</?strong>", "**"), ("<a [^>]*href=\"(mailto:[^\"]+)\"[^>]*>(.*?)</a>", "[$2]($1)"), ("<[^>]+>", ""), ("\\s+", " ")] {
            text = text.replacingOccurrences(of: from, with: to, options: .regularExpression)
        }
        for (from, to) in [("&quot;", "\""), ("&#39;", "'"), ("&nbsp;", " "), ("&lt;", "<"), ("&gt;", ">"), ("&amp;", "&")] { text = text.replacingOccurrences(of: from, with: to) }
        return text.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
