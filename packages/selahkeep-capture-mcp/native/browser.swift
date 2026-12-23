import Foundation
import Security

let extensionOrigins = ["chrome-extension://jlmfhmbefoolahhkcmfmogdmiifmmafg/", "chrome-extension://mbadnlcmggaoiblppfepfnainkapgmbm/"]
enum Failure: Error { case unavailable }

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
