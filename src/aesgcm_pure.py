"""Zero-dependency AES-256-GCM (stdlib only). For AwsToken offline generator.
Verified by decrypting a real captured booking.com Zoey.Present blob."""

# ---- AES block cipher ----
_SBOX = []
_INV = []
def _init_sbox():
    p = q = 1
    sbox = [0]*256
    while True:
        p = p ^ ((p << 1) & 0xFF) ^ (0x1B if p & 0x80 else 0)
        q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 0xFF
        if q & 0x80: q ^= 0x09
        xformed = q ^ ((q << 1)|(q >> 7)) ^ ((q << 2)|(q >> 6)) ^ ((q << 3)|(q >> 5)) ^ ((q << 4)|(q >> 4))
        sbox[p] = (xformed ^ 0x63) & 0xFF
        if p == 1: break
    sbox[0] = 0x63
    return sbox
_SBOX = _init_sbox()

_RCON = [0x01,0x02,0x04,0x08,0x10,0x20,0x40,0x80,0x1B,0x36,0x6C,0xD8,0xAB,0x4D]

def _xtime(a): return ((a << 1) ^ 0x1B) & 0xFF if a & 0x80 else (a << 1)
def _mul(a,b):
    r=0
    for _ in range(8):
        if b & 1: r ^= a
        hi = a & 0x80; a = (a<<1)&0xFF
        if hi: a ^= 0x1B
        b >>= 1
    return r

def _key_expansion(key):  # 32-byte key -> 60 words
    Nk, Nr = 8, 14
    w = [list(key[4*i:4*i+4]) for i in range(Nk)]
    for i in range(Nk, 4*(Nr+1)):
        t = list(w[i-1])
        if i % Nk == 0:
            t = t[1:]+t[:1]
            t = [_SBOX[b] for b in t]
            t[0] ^= _RCON[i//Nk - 1]
        elif i % Nk == 4:
            t = [_SBOX[b] for b in t]
        w.append([w[i-Nk][j]^t[j] for j in range(4)])
    return w

def _add_round_key(s,w,r):
    for c in range(4):
        for rr in range(4):
            s[rr][c] ^= w[r*4+c][rr]

def _encrypt_block(block, w):
    s=[[block[r+4*c] for c in range(4)] for r in range(4)]
    _add_round_key(s,w,0)
    for rnd in range(1,14):
        s=[[_SBOX[s[r][c]] for c in range(4)] for r in range(4)]
        s=[s[r][r:]+s[r][:r] for r in range(4)]            # shiftrows
        ns=[[0]*4 for _ in range(4)]                        # mixcolumns
        for c in range(4):
            col=[s[r][c] for r in range(4)]
            ns[0][c]=_mul(col[0],2)^_mul(col[1],3)^col[2]^col[3]
            ns[1][c]=col[0]^_mul(col[1],2)^_mul(col[2],3)^col[3]
            ns[2][c]=col[0]^col[1]^_mul(col[2],2)^_mul(col[3],3)
            ns[3][c]=_mul(col[0],3)^col[1]^col[2]^_mul(col[3],2)
        s=ns
        _add_round_key(s,w,rnd)
    s=[[_SBOX[s[r][c]] for c in range(4)] for r in range(4)]
    s=[s[r][r:]+s[r][:r] for r in range(4)]
    _add_round_key(s,w,14)
    return bytes(s[r][c] for c in range(4) for r in range(4))

# ---- GCM ----
def _ghash_mul(x,y):
    R=0xe1<<120; z=0; v=y
    for i in range(128):
        if (x>>(127-i))&1: z^=v
        if v&1: v=(v>>1)^R
        else: v>>=1
    return z

def _ghash(h, aad, ct):
    def blocks(d):
        return [d[i:i+16].ljust(16,b'\0') for i in range(0,len(d),16)] if d else []
    y=0
    for blk in blocks(aad)+blocks(ct):
        y = _ghash_mul(y ^ int.from_bytes(blk,'big'), h)
    lenblk=( (len(aad)*8)<<64 ) | (len(ct)*8)
    return _ghash_mul(y ^ lenblk, h)

def _gctr(w, icb, data):
    out=bytearray(); ctr=int.from_bytes(icb,'big')
    for i in range(0,len(data),16):
        ks=_encrypt_block(ctr.to_bytes(16,'big'), w)
        chunk=data[i:i+16]
        out+=bytes(a^b for a,b in zip(chunk,ks))
        ctr=(ctr & ~0xFFFFFFFF) | ((ctr+1)&0xFFFFFFFF)
    return bytes(out)

def encrypt(key, iv, plaintext, aad=b''):
    w=_key_expansion(key)
    h=int.from_bytes(_encrypt_block(b'\0'*16,w),'big')
    assert len(iv)==12
    j0=iv+b'\x00\x00\x00\x01'
    ct=_gctr(w, (int.from_bytes(j0,'big')+1).to_bytes(16,'big'), plaintext)
    s=_ghash(h, aad, ct)
    tag=bytes(a^b for a,b in zip(_gctr(w,j0,s.to_bytes(16,'big')), b'\0'*16)) if False else _gctr(w,j0,s.to_bytes(16,'big'))
    return ct, tag

def decrypt(key, iv, ct, tag, aad=b''):
    w=_key_expansion(key)
    h=int.from_bytes(_encrypt_block(b'\0'*16,w),'big')
    j0=iv+b'\x00\x00\x00\x01'
    s=_ghash(h, aad, ct)
    exp=_gctr(w,j0,s.to_bytes(16,'big'))
    if exp!=tag: raise ValueError("GCM tag mismatch")
    return _gctr(w,(int.from_bytes(j0,'big')+1).to_bytes(16,'big'),ct)
