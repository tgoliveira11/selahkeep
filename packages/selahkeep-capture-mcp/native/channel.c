// macOS only. A single memory-only handoff, restricted to the companion
// executable in the same trusted installation. No TCP listeners.
#include <sys/socket.h>
#include <sys/un.h>
#include <sys/stat.h>
#include <sys/resource.h>
#include <sys/file.h>
#include <mach-o/dyld.h>
#include <libproc.h>
#include <unistd.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <errno.h>
#include <signal.h>
#include <limits.h>

static int trusted(int fd, const char *sibling) {
    pid_t pid = 0;
    socklen_t len = sizeof(pid);
    uid_t uid; gid_t gid;
    char path[PATH_MAX], resolved[PATH_MAX], peer[PROC_PIDPATHINFO_MAXSIZE];
    uint32_t capacity = sizeof(path);
    if (getpeereid(fd, &uid, &gid) || uid != getuid() ||
        getsockopt(fd, SOL_LOCAL, LOCAL_PEERPID, &pid, &len) ||
        proc_pidpath(pid, peer, sizeof(peer)) <= 0 ||
        _NSGetExecutablePath(path, &capacity) || !realpath(path, resolved)) return 0;
    char *slash = strrchr(resolved, '/');
    if (!slash) return 0;
    slash[1] = 0;
    if (strlcat(resolved, sibling, sizeof(resolved)) >= sizeof(resolved)) return 0;
    return !strcmp(resolved,peer);
}
static int channel(struct sockaddr_un *addr) {
    struct rlimit zero = {0,0};
    if (setrlimit(RLIMIT_CORE, &zero)) return -1;
    umask(077);
    char dir[80];
    snprintf(dir,sizeof(dir),"/private/tmp/selahkeep-capture-%u",getuid());
    struct stat st;
    if (mkdir(dir,0700) && errno != EEXIST) return -1;
    if (lstat(dir,&st) || !S_ISDIR(st.st_mode) || st.st_uid != getuid() || (st.st_mode & 077)) return -1;
    memset(addr,0,sizeof(*addr));
    addr->sun_family = AF_UNIX;
    snprintf(addr->sun_path,sizeof(addr->sun_path),"%s/offer",dir);
    return socket(AF_UNIX,SOCK_STREAM,0);
}
#ifdef OFFER
int main(void) {
    alarm(120);
    struct sockaddr_un addr;
    int fd = channel(&addr);
    if (fd < 0) return 1;
    char lock[128];
    snprintf(lock,sizeof(lock),"%s.lock",addr.sun_path);
    int guard = open(lock,O_CREAT | O_RDWR | O_NOFOLLOW,0600);
    if (guard < 0 || flock(guard,LOCK_EX | LOCK_NB)) return 1;
    unsigned char buffer[65537];
    size_t size = fread(buffer,1,sizeof(buffer),stdin);
    if (!size || size > 65536 || ferror(stdin)) return 1;
    unlink(addr.sun_path);
    if (bind(fd,(void*)&addr,sizeof(addr)) || listen(fd,1)) return 1;
    if (write(1,"ready",5) != 5) return 1;
    close(1);
    for (;;) {
        int peer = accept(fd,NULL,NULL);
        if (peer < 0) return 1;
        if (!trusted(peer,"capture-host")) { close(peer); continue; }
        unlink(addr.sun_path);
        for (size_t offset=0;offset<size;) {
            ssize_t n=write(peer,buffer+offset,size-offset);
            if (n<=0) return 1;
            offset+=(size_t)n;
        }
        memset_s(buffer,sizeof(buffer),0,sizeof(buffer));
        return 0;
    }
}
#else
int take_offer(unsigned char *buffer) {
    struct sockaddr_un addr;
    int fd = channel(&addr);
    if (fd < 0) return -1;
    int size = -1;
    if (!connect(fd,(void*)&addr,sizeof(addr)) && trusted(fd,"offer")) {
        size = 0;
        while (size < 65537) {
            ssize_t n=read(fd,buffer+size,65537-size);
            if (n<0) { size=-1; break; }
            if (n==0) break;
            size+=(int)n;
        }
    }
    close(fd);
    return size;
}
#endif
