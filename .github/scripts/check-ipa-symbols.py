"""Static dyld check for an IPA: every imported symbol must be exported by the image it
binds to (two-level) or by some loaded image (flat lookup). Reports what would make
dyld abort at launch with "Symbol not found"."""
import struct
import sys
import zipfile

LC_LOAD_DYLIB, LC_LOAD_WEAK_DYLIB, LC_REEXPORT_DYLIB, LC_LOAD_UPWARD_DYLIB = 0xC, 0x80000018, 0x8000001F, 0x80000023
LC_DYLD_INFO, LC_DYLD_INFO_ONLY = 0x22, 0x80000022
LC_DYLD_EXPORTS_TRIE, LC_DYLD_CHAINED_FIXUPS = 0x80000033, 0x80000034
LC_SYMTAB, LC_DYSYMTAB = 0x2, 0xB


def uleb(b, i):
    r = s = 0
    while True:
        c = b[i]
        i += 1
        r |= (c & 0x7F) << s
        s += 7
        if c < 0x80:
            return r, i


def sleb(b, i):
    r = s = 0
    while True:
        c = b[i]
        i += 1
        r |= (c & 0x7F) << s
        s += 7
        if c < 0x80:
            if c & 0x40:
                r -= 1 << s
            return r, i


def trie_exports(b, off, size):
    out = set()
    if not size:
        return out
    t = b[off: off + size]
    stack = [(0, "")]
    seen = set()
    while stack:
        node, prefix = stack.pop()
        if node in seen or node >= len(t):
            continue
        seen.add(node)
        tsize, i = uleb(t, node)
        if tsize:
            out.add(prefix)
        i += tsize
        nchild = t[i]
        i += 1
        for _ in range(nchild):
            j = t.index(b"\0", i)
            edge = t[i:j].decode("utf-8", "replace")
            i = j + 1
            child, i = uleb(t, i)
            stack.append((child, prefix + edge))
    return out


def bind_opcodes(b, off, size, weak=False):
    """Return [(ordinal, name, weak_import)] from classic bind opcodes."""
    out = []
    i, end = off, off + size
    ordinal, name, flags = 0, "", 0
    while i < end:
        op = b[i] & 0xF0
        imm = b[i] & 0x0F
        i += 1
        if op == 0x00:
            if not weak:
                continue
        elif op == 0x10:
            ordinal = imm
        elif op == 0x20:
            ordinal, i = uleb(b, i)
        elif op == 0x30:
            ordinal = (imm | 0xF0) - 0x100 if imm else 0
        elif op == 0x40:
            j = b.index(b"\0", i)
            name = b[i:j].decode("utf-8", "replace")
            flags = imm
            i = j + 1
        elif op == 0x50:
            pass
        elif op == 0x60:
            _, i = sleb(b, i)
        elif op == 0x70:
            _, i = uleb(b, i)
        elif op == 0x80:
            _, i = uleb(b, i)
        elif op in (0x90, 0xB0):
            out.append((ordinal, name, bool(flags & 1)))
        elif op == 0xA0:
            out.append((ordinal, name, bool(flags & 1)))
            _, i = uleb(b, i)
        elif op == 0xC0:
            out.append((ordinal, name, bool(flags & 1)))
            _, i = uleb(b, i)
            _, i = uleb(b, i)
        elif op == 0xD0:
            pass
    return out


def analyse(b):
    ncmds = struct.unpack("<I", b[16:20])[0]
    off = 32
    dylibs, exports, imports = [], set(), []
    for _ in range(ncmds):
        cmd, size = struct.unpack("<II", b[off: off + 8])
        if cmd in (LC_LOAD_DYLIB, LC_LOAD_WEAK_DYLIB, LC_REEXPORT_DYLIB, LC_LOAD_UPWARD_DYLIB):
            noff = struct.unpack("<I", b[off + 8: off + 12])[0]
            dylibs.append((b[off + noff: off + size].split(b"\0", 1)[0].decode(), cmd == LC_LOAD_WEAK_DYLIB))
        elif cmd == LC_DYLD_EXPORTS_TRIE:
            doff, dsize = struct.unpack("<II", b[off + 8: off + 16])
            exports |= trie_exports(b, doff, dsize)
        elif cmd in (LC_DYLD_INFO, LC_DYLD_INFO_ONLY):
            (rb, rs, bo, bs, wo, ws, lo, ls, eo, es) = struct.unpack("<10I", b[off + 8: off + 48])
            exports |= trie_exports(b, eo, es)
            imports += bind_opcodes(b, bo, bs)
            imports += bind_opcodes(b, lo, ls)
        elif cmd == LC_DYLD_CHAINED_FIXUPS:
            doff, dsize = struct.unpack("<II", b[off + 8: off + 16])
            h = b[doff: doff + dsize]
            _, _, imp_off, sym_off, count, fmt, _ = struct.unpack("<7I", h[:28])
            for k in range(count):
                if fmt == 1:
                    v = struct.unpack("<I", h[imp_off + 4 * k: imp_off + 4 * k + 4])[0]
                    lib, weakimp, name_off = v & 0xFF, (v >> 8) & 1, v >> 9
                    lib = lib - 0x100 if lib >= 0xF0 else lib
                elif fmt == 2:
                    v = struct.unpack("<I", h[imp_off + 8 * k: imp_off + 8 * k + 4])[0]
                    lib, weakimp, name_off = v & 0xFF, (v >> 8) & 1, v >> 9
                    lib = lib - 0x100 if lib >= 0xF0 else lib
                else:
                    v = struct.unpack("<Q", h[imp_off + 16 * k: imp_off + 16 * k + 8])[0]
                    lib, weakimp, name_off = v & 0xFFFF, (v >> 16) & 1, v >> 32
                    lib = lib - 0x10000 if lib >= 0xFFF0 else lib
                j = h.index(b"\0", sym_off + name_off)
                imports.append((lib, h[sym_off + name_off: j].decode("utf-8", "replace"), bool(weakimp)))
        off += size
    return dylibs, exports, imports


z = zipfile.ZipFile(sys.argv[1])
names = z.namelist()
app = next(n.split("/")[1] for n in names if n.startswith("Payload/") and n.count("/") >= 2)
root = f"Payload/{app}/"
main_name = app[:-4]
images = {}
for n in names:
    rel = n[len(root):] if n.startswith(root) else None
    if not rel:
        continue
    parts = rel.split("/")
    if rel == main_name or (len(parts) == 3 and parts[0] == "Frameworks" and parts[2] == parts[1].replace(".framework", "")):
        b = z.read(n)
        if struct.unpack("<I", b[:4])[0] == 0xFEEDFACF:
            key = "@rpath/" + "/".join(parts[1:]) if parts[0] == "Frameworks" else "MAIN"
            images[key] = analyse(b)

all_exports = set()
for _, (_, ex, _) in images.items():
    all_exports |= ex

problems = 0
hard_problems = 0
for key, (dylibs, exports, imports) in sorted(images.items()):
    missing = []
    for lib, sym, weakimp in imports:
        if weakimp:
            continue
        if lib == 0:          # self
            continue
        if lib == -1:          # main executable
            ok = sym in images["MAIN"][1]
            target = "main executable"
        elif lib in (-2, -3):  # flat / weak lookup
            ok = sym in all_exports
            target = "any loaded image (flat lookup)"
        else:
            path, weak_lib = dylibs[lib - 1]
            if not path.startswith("@rpath/"):
                continue        # system library
            if path not in images:
                missing.append((sym, f"{path} (not embedded)"))
                continue
            ok = sym in images[path][1]
            target = path
            if not ok:
                # follow re-exports of the target one level
                for p, _ in images[path][0]:
                    if p in images and sym in images[p][1]:
                        ok = True
        if not ok:
            missing.append((sym, target))
    flat = sum(1 for l, _, _ in imports if l in (-2, -3))
    print(f"== {key}: {len(imports)} imports ({flat} flat), {len(exports)} exports, unresolved: {len(missing)}")
    for sym, target in missing[:40]:
        print(f"     MISSING {sym}   <- expected from {target}")
    problems += len(missing)
    # Flat lookups also search iOS system libraries (libc++ etc.), which this
    # check cannot see, so only bindings to a named embedded image fail the build.
    hard_problems += sum(1 for _, target in missing if "flat lookup" not in target)
print(f"\nTOTAL unresolved non-weak imports: {problems} (to embedded images: {hard_problems})")
sys.exit(1 if hard_problems else 0)
