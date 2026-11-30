const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createCovers, coverKey } = require("./covers");

// In-memory stand-in for S3Client.send: GetObject only, NoSuchKey on a miss.
function fakeS3(objects) {
  var calls = [];
  return {
    calls: calls,
    send: async function (cmd) {
      var input = cmd.input;
      calls.push(input);
      var body = objects[input.Bucket + "/" + input.Key];
      if (body === undefined) {
        var err = new Error("The specified key does not exist.");
        err.name = "NoSuchKey";
        throw err;
      }
      return { Body: { transformToByteArray: async function () { return new Uint8Array(body); } } };
    },
  };
}

test("coverKey is <id>.jpg", function () {
  assert.equal(coverKey("1342"), "1342.jpg");
});

test("s3 covers: reads <prefix>covers/<id>.jpg", async function () {
  var s3 = fakeS3({ "bkt/examples/covers/1342.jpg": Buffer.from("JPEG") });
  var covers = createCovers({ dataUri: "s3://bkt/examples/", s3: s3 });
  var img = await covers.get("1342");
  assert.equal(Buffer.from(img).toString(), "JPEG");
  assert.deepEqual(s3.calls[0], { Bucket: "bkt", Key: "examples/covers/1342.jpg" });
});

test("s3 covers: missing key is null", async function () {
  var covers = createCovers({ dataUri: "s3://bkt/examples/", s3: fakeS3({}) });
  assert.equal(await covers.get("99999999"), null);
});

test("s3 covers: other errors propagate", async function () {
  var s3 = { send: async function () { throw new Error("AccessDenied"); } };
  var covers = createCovers({ dataUri: "s3://bkt/examples/", s3: s3 });
  await assert.rejects(covers.get("1"), /AccessDenied/);
});

test("covers: non-numeric ids are null without a lookup", async function () {
  var s3 = fakeS3({});
  var covers = createCovers({ dataUri: "s3://bkt/examples/", s3: s3 });
  assert.equal(await covers.get("../secret"), null);
  assert.equal(await covers.get("12a"), null);
  assert.equal(s3.calls.length, 0);
});

test("dir covers: reads <dir>/<id>.jpg, null when absent", async function () {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), "covers-"));
  fs.writeFileSync(path.join(dir, "11.jpg"), "JPEG");
  var covers = createCovers({ dir: dir });
  assert.equal(Buffer.from(await covers.get("11")).toString(), "JPEG");
  assert.equal(await covers.get("12"), null);
});
