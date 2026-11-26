const packs = [
  {
    "name": "images-00",
    "root": "imagepacks/p00",
    "pages": []
  },
  {
    "name": "images-01",
    "root": "imagepacks/p01",
    "pages": []
  },
  {
    "name": "images-02",
    "root": "imagepacks/p02",
    "pages": []
  },
  {
    "name": "images-03",
    "root": "imagepacks/p03",
    "pages": []
  },
  {
    "name": "images-04",
    "root": "imagepacks/p04",
    "pages": []
  },
  {
    "name": "images-05",
    "root": "imagepacks/p05",
    "pages": []
  },
  {
    "name": "images-06",
    "root": "imagepacks/p06",
    "pages": []
  },
  {
    "name": "images-07",
    "root": "imagepacks/p07",
    "pages": []
  },
  {
    "name": "images-08",
    "root": "imagepacks/p08",
    "pages": []
  },
  {
    "name": "images-09",
    "root": "imagepacks/p09",
    "pages": []
  },
  {
    "name": "images-10",
    "root": "imagepacks/p10",
    "pages": []
  },
  {
    "name": "images-11",
    "root": "imagepacks/p11",
    "pages": []
  },
  {
    "name": "images-12",
    "root": "imagepacks/p12",
    "pages": []
  },
  {
    "name": "images-13",
    "root": "imagepacks/p13",
    "pages": []
  },
  {
    "name": "images-14",
    "root": "imagepacks/p14",
    "pages": []
  },
  {
    "name": "images-15",
    "root": "imagepacks/p15",
    "pages": []
  },
  {
    "name": "images-16",
    "root": "imagepacks/p16",
    "pages": []
  }
]
const loaders = {
  "images-00": () => require.async("../imagepacks/p00/ready.js"),
  "images-01": () => require.async("../imagepacks/p01/ready.js"),
  "images-02": () => require.async("../imagepacks/p02/ready.js"),
  "images-03": () => require.async("../imagepacks/p03/ready.js"),
  "images-04": () => require.async("../imagepacks/p04/ready.js"),
  "images-05": () => require.async("../imagepacks/p05/ready.js"),
  "images-06": () => require.async("../imagepacks/p06/ready.js"),
  "images-07": () => require.async("../imagepacks/p07/ready.js"),
  "images-08": () => require.async("../imagepacks/p08/ready.js"),
  "images-09": () => require.async("../imagepacks/p09/ready.js"),
  "images-10": () => require.async("../imagepacks/p10/ready.js"),
  "images-11": () => require.async("../imagepacks/p11/ready.js"),
  "images-12": () => require.async("../imagepacks/p12/ready.js"),
  "images-13": () => require.async("../imagepacks/p13/ready.js"),
  "images-14": () => require.async("../imagepacks/p14/ready.js"),
  "images-15": () => require.async("../imagepacks/p15/ready.js"),
  "images-16": () => require.async("../imagepacks/p16/ready.js")
}
module.exports = { packs, load: name => loaders[name]() }
