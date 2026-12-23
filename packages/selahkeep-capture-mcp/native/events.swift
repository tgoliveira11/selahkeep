import Foundation

// A separate Native Messaging host. No Keychain, HTTP, or note processing.
// Browser disconnection closes stdin and terminates the subscription.
@main struct InboxEvents {
    static func main() {
        do { try verifyBrowser() } catch { return }
        let marker = URL(fileURLWithPath: CommandLine.arguments[0])
            .deletingLastPathComponent().appendingPathComponent("inbox.signal")
        let fd = open(marker.path, O_EVTONLY | O_NOFOLLOW)
        var info = stat()
        guard fd >= 0, fstat(fd, &info) == 0, info.st_uid == getuid(),
              info.st_mode & S_IFMT == S_IFREG, info.st_mode & 0o077 == 0 else { return }
        let source = DispatchSource.makeFileSystemObjectSource(fileDescriptor: fd,
            eventMask: [.write, .delete, .rename, .revoke], queue: .main)
        source.setEventHandler {
            guard source.data.subtracting(.write).isEmpty else { exit(0) }
            send("inbox")
        }
        source.setRegistrationHandler { send("ready") }
        source.resume()
        DispatchQueue.global().async {
            var byte: UInt8 = 0
            _ = read(STDIN_FILENO, &byte, 1)
            exit(0)
        }
        dispatchMain()
    }

    static func send(_ event: String) {
        let data = Data("\"\(event)\"".utf8)
        var length = UInt32(data.count).littleEndian
        FileHandle.standardOutput.write(Data(bytes: &length, count: 4) + data)
    }
}
