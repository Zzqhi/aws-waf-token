// === checksum builder: returns crc32hex(json) + "#" + json (the plaintext that gets AES-GCM-encrypted) ===
// encode(input): crcHex = hexEncoder.encode(crc32.calculate(utf8Encoder.encode(jsonEncoder.encode(input))))
//               return crcHex + CRC_JSON_SEPARATOR + jsonStr   (CRC_JSON_SEPARATOR = "#")

// --- CRC32 (IEEE) module ---
        'use strict';

            var _0x28d17d = a0_0x2aa4;
            _0x167f69["__esModule"] = 1;
            var _0x5771a0 = function () {
              var _0x1149b2 = a0_0x2aa4,
                _0x5eee12 = ["calculate", 14457, 3988292384, "IEEE_POLYNOMIAL", "useragentEncryptBlob", "prototype", "buildCrcTable", 682];
              function _0x108fbc() {}
              return _0x108fbc[_0x5eee12[5]][_0x5eee12[6]] = function () {
                var _0x3a21d7 = ["IEEE_POLYNOMIAL", "crcTable", 1, 6436, 8, 18466, 256, 0];
                this[_0x3a21d7[1]] = [];
                for (var _0x3459d0 = _0x3a21d7[7]; _0x3459d0 < _0x3a21d7[6]; _0x3459d0++) {
                  for (var _0x1eb964 = _0x3459d0, _0x22d705 = _0x3a21d7[7]; _0x22d705 < _0x3a21d7[4]; _0x22d705++) _0x3a21d7[2] == (_0x3a21d7[2] & _0x1eb964) ? _0x1eb964 = _0x1eb964 >>> _0x3a21d7[2] ^ _0x108fbc[_0x3a21d7[0]] : _0x1eb964 >>>= _0x3a21d7[2];
                  this[_0x3a21d7[1]][_0x3459d0] = _0x1eb964;
                }
              }, _0x108fbc[_0x5eee12[5]][_0x5eee12[0]] = function (_0x4c4f9a) {
                var _0x1f5ef0 = ["charCodeAt", 0, 255, 8, "buildCrcTable", "crcTable", 4294967295, "length"];
                this[_0x1f5ef0[5]] || this[_0x1f5ef0[4]]();
                var _0x221084,
                  _0x1b19d2 = _0x1f5ef0[1];
                _0x1b19d2 ^= _0x1f5ef0[6];
                for (var _0x216066 = _0x1f5ef0[1]; _0x216066 < _0x4c4f9a[_0x1f5ef0[7]]; _0x216066++) _0x221084 = _0x1f5ef0[2] & (_0x1b19d2 ^ _0x4c4f9a[_0x1f5ef0[0]](_0x216066)), _0x1b19d2 = _0x1b19d2 >>> _0x1f5ef0[3] ^ this[_0x1f5ef0[5]][_0x221084];
                return _0x1f5ef0[6] ^ _0x1b19d2;
              }, _0x108fbc[_0x5eee12[3]] = _0x5eee12[2], _0x108fbc;
            }();
            _0x167f69["default"] = _0x5771a0;
   

// --- checksum encode() wrapper ---
eb, _0x39def1) {
            'use strict';

            _0x2a1eeb["__esModule"] = 1;
            var _0x2c49d9 = function () {
              var _0x310a56 = ["prototype", "#", "jsonEncoder", "CRC_JSON_SEPARATOR", "crc32", "hexEncoder", "utf8Encoder", "encode"];
              function _0x5bc227(_0x522a2e, _0x32a9ef, _0x877cff, _0x1468eb) {
                this[_0x310a56[2]] = _0x522a2e, this[_0x310a56[6]] = _0x32a9ef, this[_0x310a56[5]] = _0x877cff, this[_0x310a56[4]] = _0x1468eb;
              }
              return _0x5bc227[_0x310a56[0]][_0x310a56[7]] = function (_0x40e449) {
                var _0x509a3b = a0_0x2aa4,
                  _0x202a71 = ["hexEncoder", "crc32", "utf8Encoder", "CRC_JSON_SEPARATOR", "calculate", "jsonEncoder", "encode"],
                  _0x4effb1 = this[_0x202a71[2]][_0x202a71[6]](this[_0x202a71[5]][_0x202a71[6]](_0x40e449));
                return this[_0x202a71[0]][_0x202a71[6]](this[_0x202a71[1]][_0x202a71[4]](_0x4effb1)) + _0x5bc227[_0x202a71[3]] + _0x4effb1;
              }, _0x5bc227[_0x310a56[3]] = _0x310a56[1], _0x5bc227;
            }();
            _0x2a1eeb["default"] = _0x2c49d9;
          }, function (_0x379267, _0x37d92f, _0x7661bc) {
    