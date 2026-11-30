// Book cover images, mirrored from Project Gutenberg (books/fetch-covers.sh)
// so pages don't hotlink gutenberg.org. On labs (LABS_DATA_URI set) each cover
// is <prefix>covers/<id>.jpg in S3; locally it's <dir>/<id>.jpg.
const fs = require("fs");
const path = require("path");
const { S3Client, GetObjectCommand } = require("@aws-sdk/client-s3");
const { parseS3Uri } = require("./compare-store");

const coverKey = function (id) {
  return id + ".jpg";
};

const dirCovers = function (dir) {
  return async function (id) {
    try {
      return fs.readFileSync(path.join(dir, coverKey(id)));
    } catch (e) {
      return null;
    }
  };
};

const s3Covers = function (dataUri, s3) {
  var loc = parseS3Uri(dataUri);
  return async function (id) {
    try {
      var obj = await s3.send(new GetObjectCommand({
        Bucket: loc.bucket, Key: loc.prefix + "covers/" + coverKey(id),
      }));
      return await obj.Body.transformToByteArray();
    } catch (e) {
      if (e.name === "NoSuchKey") return null;
      throw e;
    }
  };
};

// opts: { dataUri, s3 } for S3 (s3 defaults to a real client), or { dir }.
// get(id) resolves to the image bytes, or null if there's no such cover.
const createCovers = function (opts) {
  var read = opts.dataUri
    ? s3Covers(opts.dataUri, opts.s3 || new S3Client({}))
    : dirCovers(opts.dir);
  return {
    get: async function (id) {
      if (!/^\d+$/.test(String(id))) return null;
      return read(String(id));
    },
  };
};

module.exports = { createCovers, coverKey };
