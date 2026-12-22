import Foundation
import Security

#if LOCAL_CAPTURE
let origin = "http://localhost:3001"
#else
let origin = "https://www.selahkeep.com"
#endif
let extensionOrigins = ["chrome-extension://jlmfhmbefoolahhkcmfmogdmiifmmafg/", "chrome-extension://mbadnlcmggaoiblppfepfnainkapgmbm/"]
enum Failure: Error { case unavailable }
typealias Fields = [String: String]

func verifyBrowser() throws {
    var parent: SecCode?
    var requirement: SecRequirement?
    let rule = "anchor apple generic and identifier \"com.brave.Browser\" and certificate leaf[subject.OU] = \"KL8N8XSYF4\""
    let attrs = [kSecGuestAttributePid as String: getppid()] as CFDictionary
    guard let caller = CommandLine.arguments.dropFirst().first, extensionOrigins.contains(caller),
          SecCodeCopyGuestWithAttributes(nil, attrs, [], &parent) == errSecSuccess,
          let parent,
          SecRequirementCreateWithString(rule as CFString, [], &requirement) == errSecSuccess,
          let requirement,
          SecCodeCheckValidity(parent, [], requirement) == errSecSuccess else { throw Failure.unavailable }
}

// Keep each account and deployment in its own local Keychain item.
func credentialQuery(_ owner: String) -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword,
     kSecAttrAccount as String: owner,
     kSecAttrService as String: "com.selahkeep.capture." + origin]
}

func store(_ value: Fields, owner: String) throws {
    guard value["ownerId"] == owner else { throw Failure.unavailable }
    let query = credentialQuery(owner)
    let data = try JSONEncoder().encode(value)
    let updates = [kSecValueData as String: data]
    let item = query.merging(updates) { _, new in new }
    let status = SecItemAdd(item as CFDictionary, nil)
    if status == errSecDuplicateItem {
        guard SecItemUpdate(query as CFDictionary, updates as CFDictionary) == errSecSuccess
            else { throw Failure.unavailable }
    } else if status != errSecSuccess { throw Failure.unavailable }
}

func load(_ owner: String) throws -> Fields {
    var result: CFTypeRef?
    var find = credentialQuery(owner)
    find[kSecReturnData as String] = true
    guard SecItemCopyMatching(find as CFDictionary, &result) == errSecSuccess,
          let data = result as? Data else { throw Failure.unavailable }
    let fields = try JSONDecoder().decode(Fields.self, from: data)
    guard fields["ownerId"] == owner else { throw Failure.unavailable }
    return fields
}

func forget(_ owner: String) throws {
    let status = SecItemDelete(credentialQuery(owner) as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else { throw Failure.unavailable }
}

final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
func request(_ action: String, _ fields: Fields, bearer: String? = nil) async throws -> Fields {
    let config = URLSessionConfiguration.ephemeral
    config.httpShouldSetCookies = false
    config.urlCache = nil
    config.urlCredentialStorage = nil
    config.httpCookieStorage = nil
    let session = URLSession(configuration:config,delegate:NoRedirect(),delegateQueue:nil)
    defer { session.invalidateAndCancel() }
    var req = URLRequest(url:URL(string:origin + "/api/integrations/capture/" + action)!)
    req.httpMethod = "POST"
    req.timeoutInterval = 15
    req.setValue("application/json",forHTTPHeaderField:"Content-Type")
    if let bearer { req.setValue("Bearer " + bearer,forHTTPHeaderField:"Authorization") }
    req.httpBody = try JSONEncoder().encode(fields)
    let (data,response) = try await session.data(for:req)
    guard (response as? HTTPURLResponse)?.statusCode == 200, data.count < 2048 else { throw Failure.unavailable }
    return try JSONDecoder().decode(Fields.self,from:data)
}

func handle(_ msg: Fields) async throws -> Fields {
    guard let owner = msg["owner"], UUID(uuidString:owner) != nil else { throw Failure.unavailable }
    if msg["action"] == "pair", let code = msg["code"], code.count == 43 {
        let key = try await request("redeem",["code":code])
        guard key["ownerId"] == owner, key["rawKey"]?.hasPrefix("sp_") == true,
              key["keyId"] != nil else { throw Failure.unavailable }
        try store(key, owner: owner)
        return ["paired":"yes"]
    }
    let key = try load(owner)
    guard key["ownerId"] == owner, let raw = key["rawKey"] else { throw Failure.unavailable }
    switch msg["action"] {
    case "receive":
        var bytes = [UInt8](repeating:0,count:65537)
        let n = Int(take_offer(&bytes))
        guard n > 0, n <= 65536, let text = String(bytes:bytes.prefix(n),encoding:.utf8) else { throw Failure.unavailable }
        return ["responseText":text]
    case "forget":
        if msg["keyId"] == key["keyId"] { try forget(owner) }
        return ["done":"yes"]
    case "authorize":
        guard let id = msg["id"], UUID(uuidString:id) != nil, let digest = msg["digest"],
              digest.count == 64, digest.allSatisfy({ $0.isHexDigit }) else { throw Failure.unavailable }
        let result = try await request("authorize",["id":id,"digest":digest],bearer:raw)
        guard let ticket = result["ticket"] else { throw Failure.unavailable }
        return ["ticket":ticket]
    default: throw Failure.unavailable
    }
}

func readExactly(_ n:Int) throws -> Data {
    var out = Data()
    while out.count < n {
        guard let next = try FileHandle.standardInput.read(upToCount:n-out.count), !next.isEmpty else { throw Failure.unavailable }
        out.append(next)
    }
    return out
}

#if KEYCHAIN_TEST && LOCAL_CAPTURE
@main struct TestCredential {
    static func main() throws {
        let owner = "test-" + CommandLine.arguments[2]
        let first = ["ownerId":owner, "rawKey":"synthetic-a"]
        let second = ["ownerId":owner, "rawKey":"synthetic-b"]
        switch CommandLine.arguments[1] {
        case "create": try store(first, owner: owner)
        case "rotate":
            guard try load(owner) == first, (try? load(owner + "-other")) == nil
                else { throw Failure.unavailable }
            try store(second, owner: owner)
        case "delete":
            guard try load(owner) == second else { throw Failure.unavailable }
            try forget(owner)
            guard (try? load(owner)) == nil else { throw Failure.unavailable }
        case "cleanup": try forget(owner)
        default: throw Failure.unavailable
        }
    }
}
#else
@main struct CaptureHost {
    static func main() async {
        do { try verifyBrowser() } catch { return }
        while true {
            alarm(900)
            let msg: Fields
            do {
                let n = try readExactly(4).withUnsafeBytes { Int($0.loadUnaligned(as:UInt32.self).littleEndian) }
                guard n > 0, n <= 1024 else { return }
                msg = try JSONDecoder().decode(Fields.self,from:readExactly(n))
            } catch { return }
            alarm(30)
            let result = (try? await handle(msg)) ?? [:]
            guard let data = try? JSONEncoder().encode(result) else { return }
            var length = UInt32(data.count).littleEndian
            FileHandle.standardOutput.write(Data(bytes:&length,count:4) + data)
        }
    }
}
#endif
