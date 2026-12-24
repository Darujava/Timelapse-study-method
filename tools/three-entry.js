// vendor/three.js のもと。使う部品を増やすときはここに足して、次のコマンドで作り直す
//   npm i three@0.187 esbuild（リポジトリの外で）
//   NODE_PATH=<その node_modules> npx esbuild tools/three-entry.js --bundle --minify --format=esm --outfile=vendor/three.js --banner:js="$(head -4 vendor/three.js)"
export {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CircleGeometry,
  Color, ConeGeometry, CylinderGeometry, DataTexture, DirectionalLight, DoubleSide, ExtrudeGeometry, Fog, Group,
  IcosahedronGeometry, InstancedMesh, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, MathUtils, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial,
  Object3D, OctahedronGeometry, PCFShadowMap, PMREMGenerator, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, RGBAFormat, Raycaster,
  RepeatWrapping, RingGeometry, SRGBColorSpace, Scene, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry, Spherical, TextureLoader, TorusGeometry, TubeGeometry, Vector2, Vector3,
  WebGLRenderer,
} from 'three';
export { OrbitControls } from 'three/addons/controls/OrbitControls.js';
export { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
