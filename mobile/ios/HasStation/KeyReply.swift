import Foundation

/// The two replies a sign-in key gives the server, in the same standard form (WebAuthn) as a passkey.
enum KeyReply {
    /// The key belongs to this device, and the person was present and confirmed with Face ID or the passcode.
    private static let confirmed: UInt8 = 0x05

    /// `type` is "webauthn.create" or "webauthn.get". The server compares each value.
    static func client(_ type: String, _ challenge: String, _ origin: String) -> Data {
        Data("{\"type\":\"\(type)\",\"challenge\":\"\(challenge)\",\"origin\":\"\(origin)\",\"crossOrigin\":false}".utf8)
    }

    /// What is signed together with the hash of `client`. The counter stays 0, as for passkeys.
    static func signIn(site: Data) -> Data { site + [confirmed, 0, 0, 0, 0] }

    /// `point` is the P-256 public key: 0x04, then x and y with 32 bytes each.
    static func registration(site: Data, id: Data, point: Data) -> Data {
        let point = [UInt8](point), x = point[1..<33], y = point[33..<65]
        var data = site + [confirmed | 0x40, 0, 0, 0, 0]
        data += [UInt8](repeating: 0, count: 16)
        data += [UInt8(id.count >> 8), UInt8(id.count & 0xFF)]
        data += id
        data += [0xA5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]
        data += x
        data += [0x22, 0x58, 0x20]
        data += y
        // {"fmt": "none", "attStmt": {}, "authData": data}
        var reply = Data([0xA3, 0x63]) + Data("fmt".utf8) + [0x64] + Data("none".utf8)
        reply += [0x67]
        reply += Data("attStmt".utf8)
        reply += [0xA0, 0x68]
        reply += Data("authData".utf8)
        reply += [0x58, UInt8(data.count)]
        return reply + data
    }
}
