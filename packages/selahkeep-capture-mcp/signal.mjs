import { openSync, closeSync, fstatSync, writeSync, constants } from "node:fs";

// The marker contains one constant byte. Its write wakes kqueue subscribers.
// Never change a successful storage receipt if no browser is listening.
export function signalInbox(
  marker = new URL("./dist/inbox.signal", import.meta.url),
) {
  let fd;
  try {
    fd = openSync(
      marker,
      constants.O_WRONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    const info = fstatSync(fd);
    if (
      !info.isFile() ||
      info.nlink !== 1 ||
      info.uid !== process.getuid() ||
      info.mode & 0o077
    )
      return;
    writeSync(fd, "1", 0);
  } catch {
    // Unlock and Check inbox are independent recovery paths.
  } finally {
    if (fd !== undefined) {
      try {
        closeSync(fd);
      } catch {
        /* best effort */
      }
    }
  }
}
