import Foundation
import Security

struct APIError: LocalizedError {
    var message: String
    var code: String?
    var status: Int?
    var errorDescription: String? { message }
}

/// The refresh token, kept in the Keychain on this iPhone only.
enum Keychain {
    private static func query(_ key: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "com.has-station.app", kSecAttrAccount as String: key]
    }
    static func read(_ key: String) -> String? {
        var search = query(key)
        search[kSecReturnData as String] = true
        var found: CFTypeRef?
        guard SecItemCopyMatching(search as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }
    static func write(_ key: String, _ value: String?) {
        SecItemDelete(query(key) as CFDictionary)
        guard let value else { return }
        var item = query(key)
        item[kSecValueData as String] = Data(value.utf8)
        item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        SecItemAdd(item as CFDictionary, nil)
    }
}

/// Talks to has-station.com the way the website does: a Firebase token on every request plus the
/// server's own sign-in cookie, which URLSession keeps.
@MainActor
final class API {
    static let shared = API()
    static let origin = "https://has-station.com"

    let session: URLSession
    /// The account chosen on Home; report pages use it.
    var workspace: Workspace?
    /// The owner is looking at the app as this employee; the server answers reads as that person and refuses changes.
    var previewEmployee: String?
    /// True while looking at the app as an employee or a role: nothing is saved.
    var previewing = false
    /// Called when the server no longer accepts this sign-in.
    var onSignedOut: (() -> Void)?

    private var apiKey: String?
    private var idToken: String?
    private var idTokenExpiry = Date.distantPast
    private var refreshing: Task<String, Error>?

    private init() {
        let configuration = URLSessionConfiguration.default
        configuration.urlCache = nil
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        configuration.timeoutIntervalForRequest = 30
        #if DEBUG
        if Demo.screen != nil { configuration.protocolClasses = [DemoServer.self] }
        #endif
        session = URLSession(configuration: configuration)
    }

    // MARK: Firebase sign-in

    var hasSavedLogin: Bool { Keychain.read("refresh") != nil }

    private func firebaseKey() async throws -> String {
        if let apiKey { return apiKey }
        let object = try await json("/__/firebase/init.json", signedIn: false)
        guard let key = object["apiKey"] as? String else { throw APIError(message: "Unable to connect. Please try again.") }
        apiKey = key
        return key
    }

    private func firebase(_ url: String, _ body: [String: Any]) async throws -> [String: Any] {
        var request = URLRequest(url: URL(string: url + "?key=" + (try await firebaseKey()))!)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await session.data(for: request)
        let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        guard (response as? HTTPURLResponse)?.statusCode == 200 else {
            let code = (object["error"] as? [String: Any])?["message"] as? String ?? ""
            throw APIError(message: code.hasPrefix("TOO_MANY_ATTEMPTS") ? "Too many attempts. Please wait and try again." : "Unable to sign in. Check your email and password.", code: "auth/" + code)
        }
        return object
    }

    private func keep(token: Any?, refresh: Any?, seconds: Any?) throws {
        guard let token = token as? String, let refresh = refresh as? String else { throw APIError(message: "Unable to sign in. Please try again.") }
        idToken = token
        idTokenExpiry = Date().addingTimeInterval((Double(seconds as? String ?? "") ?? 3600) - 120)
        Keychain.write("refresh", refresh)
    }

    func signIn(email: String, password: String) async throws {
        let reply = try await firebase("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword", ["email": email, "password": password, "returnSecureToken": true])
        try keep(token: reply["idToken"], refresh: reply["refreshToken"], seconds: reply["expiresIn"])
    }

    func signIn(customToken: String) async throws {
        let reply = try await firebase("https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken", ["token": customToken, "returnSecureToken": true])
        try keep(token: reply["idToken"], refresh: reply["refreshToken"], seconds: reply["expiresIn"])
    }

    // MARK: Password links from emails

    /// nil when the link was already used or is too old.
    private func passwordLink(_ body: [String: Any]) async throws -> JSON? {
        do { return JSON(try await firebase("https://identitytoolkit.googleapis.com/v1/accounts:resetPassword", body)) }
        catch let error as APIError {
            let code = error.code ?? ""
            if code.contains("EXPIRED_OOB_CODE") || code.contains("INVALID_OOB_CODE") { return nil }
            if code.contains("WEAK_PASSWORD") || code.contains("PASSWORD_DOES_NOT_MEET_REQUIREMENTS") { throw APIError(message: "Your password does not meet the requirements below. Check them and try again.") }
            if code.hasPrefix("auth/") { throw APIError(message: "Unable to save your password. Please try again, or request a new link.") }
            throw error
        }
    }

    /// The address a password link belongs to.
    func passwordLinkEmail(_ code: String) async throws -> String? {
        guard let reply = try await passwordLink(["oobCode": code]), reply.requestType.text == "PASSWORD_RESET" else { return nil }
        return reply.email.text
    }

    func savePassword(_ password: String, code: String) async throws -> Bool { try await passwordLink(["oobCode": code, "newPassword": password]) != nil }

    /// Checks the current password, then saves the new one. Every device has to sign in again afterwards.
    func changePassword(from current: String, to password: String) async throws {
        guard !previewing else { throw APIError(message: "Preview is read-only. Exit preview to save changes.", status: 403) }
        _ = try await token()
        guard let email = signInEmail else { throw APIError(message: "Your login email is not available. Please sign in again.") }
        let service = "https://identitytoolkit.googleapis.com/v1/accounts:", fresh: [String: Any]
        do { fresh = try await firebase(service + "signInWithPassword", ["email": email, "password": current, "returnSecureToken": true]) }
        catch let error as APIError where error.code?.contains("INVALID_PASSWORD") == true || error.code?.contains("INVALID_LOGIN_CREDENTIALS") == true {
            throw APIError(message: "Your current password is not correct.")
        }
        do { _ = try await firebase(service + "update", ["idToken": fresh["idToken"] ?? "", "password": password, "returnSecureToken": false]) }
        catch let error as APIError where error.code?.contains("WEAK_PASSWORD") == true || error.code?.contains("PASSWORD_DOES_NOT_MEET_REQUIREMENTS") == true {
            throw APIError(message: "Your new password does not meet the requirements.")
        } catch let error as APIError where error.code?.hasPrefix("auth/") == true {
            throw APIError(message: "Unable to change your password. Please try again.")
        }
    }

    func passwordRules() async throws -> [PasswordRule] {
        let url = URL(string: "https://identitytoolkit.googleapis.com/v2/passwordPolicy?key=" + (try await firebaseKey()))!
        guard let (data, response) = try? await session.data(from: url), (response as? HTTPURLResponse)?.statusCode == 200, let policy = try? JSONSerialization.jsonObject(with: data) else {
            throw APIError(message: "Unable to load the password requirements. Please try again.")
        }
        return PasswordRule.list(JSON(policy))
    }

    func forgetLogin() {
        refreshing?.cancel()
        refreshing = nil
        idToken = nil
        idTokenExpiry = .distantPast
        workspace = nil
        previewEmployee = nil
        previewing = false
        Keychain.write("refresh", nil)
        for cookie in HTTPCookieStorage.shared.cookies(for: URL(string: Self.origin)!) ?? [] { HTTPCookieStorage.shared.deleteCookie(cookie) }
    }

    /// The address this person signs in with, read from the sign-in token.
    var signInEmail: String? {
        guard let part = idToken?.split(separator: ".").dropFirst().first, let data = Data(base64URL: String(part)) else { return nil }
        return ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["email"] as? String
    }

    private func token() async throws -> String {
        #if DEBUG
        if Demo.screen != nil { return "demo" }
        #endif
        if let idToken, idTokenExpiry > Date() { return idToken }
        if let refreshing { return try await refreshing.value }
        guard let refresh = Keychain.read("refresh") else { throw APIError(message: "Please sign in.", code: "REAUTH_REQUIRED", status: 401) }
        let task = Task { () throws -> String in
            do {
                let reply = try await firebase("https://securetoken.googleapis.com/v1/token", ["grant_type": "refresh_token", "refresh_token": refresh])
                try keep(token: reply["id_token"], refresh: reply["refresh_token"], seconds: reply["expires_in"])
                return idToken ?? ""
            } catch let error as APIError where error.code?.hasPrefix("auth/") == true {
                throw APIError(message: "Your sign-in ended. Please sign in again.", code: "REAUTH_REQUIRED", status: 401)
            }
        }
        refreshing = task
        defer { refreshing = nil }
        return try await task.value
    }

    // MARK: Requests

    private func request(_ path: String, body: [String: Any]?, signedIn: Bool) async throws -> URLRequest {
        guard let url = URL(string: Self.origin + path) else { throw APIError(message: "Unable to open this page.") }
        if body != nil, previewing, path != "/auth-api/activity", path != "/auth-api/logout" { throw APIError(message: "Preview is read-only. Exit preview to save changes.", status: 403) }
        var request = URLRequest(url: url)
        if let body {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.setValue(Self.origin, forHTTPHeaderField: "Origin")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        if signedIn {
            request.setValue("Bearer " + (try await token()), forHTTPHeaderField: "Authorization")
            if let previewEmployee, !["/auth-api", "/employee-preview-api", "/role-permissions-api", "/has-page-api"].contains(where: { path.hasPrefix($0) }) {
                request.setValue(previewEmployee, forHTTPHeaderField: "X-HAS-Employee-Preview")
            }
            if let workspace, let data = try? JSONEncoder().encode(workspace) {
                request.setValue(String(data: data, encoding: .utf8), forHTTPHeaderField: "X-Workspace-Account")
            }
        }
        return request
    }

    /// `timeout` in seconds, where waiting the usual half a minute is too long.
    func data(_ path: String, body: [String: Any]? = nil, signedIn: Bool = true, timeout: TimeInterval? = nil) async throws -> Data {
        var sent = try await request(path, body: body, signedIn: signedIn)
        if let timeout { sent.timeoutInterval = timeout }
        let data: Data, response: URLResponse
        do { (data, response) = try await session.data(for: sent) }
        catch let error as URLError where error.code != .cancelled {
            throw APIError(message: "Unable to connect. Check your connection and try again.", code: "NETWORK")
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            let error = APIError(message: object?["error"] as? String ?? "Something went wrong (\(status)). Please try again.", code: object?["code"] as? String, status: status)
            if status == 401, signedIn, !path.hasPrefix("/auth-api") { onSignedOut?() }
            throw error
        }
        return data
    }

    @discardableResult
    func json(_ path: String, body: [String: Any]? = nil, signedIn: Bool = true) async throws -> [String: Any] {
        let reply = try await data(path, body: body, signedIn: signedIn)
        guard let object = try? JSONSerialization.jsonObject(with: reply) as? [String: Any] else {
            throw APIError(message: "The server sent an unexpected reply. Please try again.")
        }
        return object
    }

    func get<T: Decodable>(_ type: T.Type, _ path: String, body: [String: Any]? = nil, timeout: TimeInterval? = nil) async throws -> T {
        let reply = try await data(path, body: body, timeout: timeout)
        do { return try JSONDecoder().decode(type, from: reply) }
        catch { throw APIError(message: "The server sent an unexpected reply. Please try again.") }
    }

    /// Live updates: the connection stays open and is dropped after 35 silent seconds.
    func lines(_ path: String) async throws -> AsyncLineSequence<URLSession.AsyncBytes> {
        var sent = try await request(path, body: nil, signedIn: true)
        sent.timeoutInterval = 35
        let (bytes, response) = try await session.bytes(for: sent)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw APIError(message: "Shared connection unavailable") }
        return bytes.lines
    }

    /// Saves a downloaded file under a readable name so it can be previewed or shared.
    func file(_ path: String, body: [String: Any]? = nil, name: String) async throws -> URL {
        let contents = try await data(path, body: body)
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appendingPathComponent(name.replacingOccurrences(of: "/", with: "-"))
        try contents.write(to: url, options: .completeFileProtection)
        return url
    }
}
