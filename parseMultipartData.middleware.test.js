import { parseMultipartData } from "./src/middleware/parseMultipartData.middleware.js";

describe("parseMultipartData Middleware", () => {
  let req;
  let res; // Not used, but good practice to have
  let next;

  beforeEach(() => {
    req = { body: {}, files: [] };
    res = {};
    next = jest.fn();
  });

  it("should call next() without changes if no relevant fields are present", () => {
    req.body = { name: "test" };
    parseMultipartData(req, res, next);
    expect(req.body.size).toBeUndefined();
    expect(req.body.images).toEqual([]);
    expect(next).toHaveBeenCalled();
  });

  it("should parse a stringified 'size' array", () => {
    const sizeArray = [{ size: "M", quantity: 10 }];
    req.body.size = JSON.stringify(sizeArray);
    parseMultipartData(req, res, next);
    expect(req.body.size).toEqual(sizeArray);
    expect(next).toHaveBeenCalled();
  });

  it("should handle invalid JSON in 'size' by defaulting to an empty array", () => {
    req.body.size = "[{size: 'M'}]"; // Invalid JSON (keys need quotes)
    parseMultipartData(req, res, next);
    expect(req.body.size).toEqual([]);
    expect(next).toHaveBeenCalled();
  });

  it("should combine 'req.files' and a stringified 'images' array", () => {
    req.files = [{ path: "new-image.jpg" }];
    req.body.images = JSON.stringify(["old-image.jpg"]);
    parseMultipartData(req, res, next);
    expect(req.body.images).toEqual(["new-image.jpg", "old-image.jpg"]);
    expect(next).toHaveBeenCalled();
  });

  it("should combine 'req.files' and a comma-separated 'images' string", () => {
    req.files = [{ path: "new-image.jpg" }];
    req.body.images = "image1.jpg, image2.jpg";
    parseMultipartData(req, res, next);
    expect(req.body.images).toEqual(["new-image.jpg", "image1.jpg", "image2.jpg"]);
    expect(next).toHaveBeenCalled();
  });

  it("should combine 'req.files' and an existing 'images' array", () => {
    req.files = [{ path: "new-image.jpg" }];
    req.body.images = ["old-image.jpg"];
    parseMultipartData(req, res, next);
    expect(req.body.images).toEqual(["new-image.jpg", "old-image.jpg"]);
    expect(next).toHaveBeenCalled();
  });

  it("should handle only having req.files", () => {
    req.files = [{ path: "new-image.jpg" }];
    parseMultipartData(req, res, next);
    expect(req.body.images).toEqual(["new-image.jpg"]);
    expect(next).toHaveBeenCalled();
  });

  it("should handle only having req.body.images as an array", () => {
    req.body.images = ["image1.jpg"];
    parseMultipartData(req, res, next);
    expect(req.body.images).toEqual(["image1.jpg"]);
    expect(next).toHaveBeenCalled();
  });
});