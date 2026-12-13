#!/usr/bin/env python3
"""Set android:versionCode / android:versionName in a binary AndroidManifest.xml.
Usage: axml_version.py <in.xml> <out.xml> <versionCode> <versionName>

The new versionName is appended to the string pool (existing strings and their
indices are untouched); only the <manifest> element's two attribute values
change.
"""
import struct
import sys

src, dst, vcode, vname = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
b = bytearray(open(src, "rb").read())
ftype, fhsz, fsize = struct.unpack_from("<HHI", b, 0)
assert ftype == 0x0003 and fsize == len(b), "not a binary XML"

# ---- string pool
sp = fhsz
stype, shsz, ssize, scount, stycount, flags, sstart, stystart = struct.unpack_from("<HHIIIIII", b, sp)
assert stype == 0x0001
utf8 = bool(flags & 0x100)
offs = struct.unpack_from("<%dI" % scount, b, sp + shsz)
sty_offs = struct.unpack_from("<%dI" % stycount, b, sp + shsz + 4 * scount)
data0 = sp + sstart


def dec(o):
    p = data0 + o
    if utf8:
        n = b[p]; p += 1
        if n & 0x80:
            p += 1
        m = b[p]; p += 1
        if m & 0x80:
            m = ((m & 0x7F) << 8) | b[p]; p += 1
        return bytes(b[p:p + m]).decode("utf-8")
    n = struct.unpack_from("<H", b, p)[0]; p += 2
    if n & 0x8000:
        n = ((n & 0x7FFF) << 16) | struct.unpack_from("<H", b, p)[0]; p += 2
    return bytes(b[p:p + 2 * n]).decode("utf-16-le")


def enc(s):
    if utf8:
        raw = s.encode("utf-8")
        assert len(s) < 0x80 and len(raw) < 0x80
        return bytes([len(s), len(raw)]) + raw + b"\0"
    assert len(s) < 0x8000
    return struct.pack("<H", len(s)) + s.encode("utf-16-le") + b"\0\0"


strings = [dec(o) for o in offs]
styles_blob = bytes(b[sp + stystart:sp + ssize]) if stycount else b""
new_idx = len(strings)
strings.append(vname)

blob = bytearray(); new_offs = []
for s in strings:
    new_offs.append(len(blob)); blob += enc(s)
while len(blob) % 4:
    blob += b"\0"
hdr_len = shsz + 4 * len(strings) + 4 * stycount
new_sstart = hdr_len
new_stystart = (hdr_len + len(blob)) if stycount else 0
pool = bytearray(struct.pack("<HHIIIIII", 0x0001, shsz, 0, len(strings), stycount, flags,
                             new_sstart, new_stystart))
pool += b"\0" * (shsz - 28)
pool += struct.pack("<%dI" % len(new_offs), *new_offs)
pool += struct.pack("<%dI" % stycount, *sty_offs)
pool += blob + styles_blob
struct.pack_into("<I", pool, 4, len(pool))
rest = b[sp + ssize:]
out = bytearray(b[:sp]) + pool + rest
struct.pack_into("<I", out, 4, len(out))


# ---- <manifest> attributes
def idx(name):
    return strings.index(name)


p = fhsz + len(pool)
done = set()
while p < len(out):
    ctype, chsz, csize = struct.unpack_from("<HHI", out, p)
    if ctype == 0x0102:  # START_ELEMENT
        ext = p + chsz
        ns, name, astart, asize, acount = struct.unpack_from("<iiHHH", out, ext)
        if name >= 0 and strings[name] == "manifest":
            for k in range(acount):
                a = ext + astart + k * asize
                ans, aname, araw, tsz, tres, ttype, tdata = struct.unpack_from("<iiiHBBI", out, a)
                an = strings[aname]
                if an == "versionCode":
                    assert ttype == 0x10
                    struct.pack_into("<I", out, a + 16, vcode); done.add(an)
                elif an == "versionName":
                    assert ttype == 0x03
                    struct.pack_into("<i", out, a + 8, new_idx)
                    struct.pack_into("<I", out, a + 16, new_idx); done.add(an)
            break
    p += csize
assert done == {"versionCode", "versionName"}, done
open(dst, "wb").write(out)
print(f"versionCode={vcode} versionName={vname!r} (string #{new_idx}, utf8={utf8}) size {len(b)} -> {len(out)}")
