/**
 * The only parts of three.js the Campus Gate uses, plus the few that @react-three/fiber needs for
 * itself (docs/v3/ARCHITECTURE.md §5.1, the 220 KB budget). `@react-three/fiber` does
 * `import * as THREE from "three"` and registers all of it, which stops a bundler from dropping
 * anything; `next.config.ts` points the bare specifier `three` here, so only these classes ship.
 *
 * To use another three.js class in the scene, add it here. A name that is missing shows up as a
 * build warning (`export 'X' was not found`) and an undefined class at run time, which the Gate's
 * e2e test and the scene's own mount would catch.
 */
export {
  // what fiber itself reaches for
  ACESFilmicToneMapping,
  BasicShadowMap,
  Clock,
  Color,
  ColorManagement,
  Layers,
  LinearSRGBColorSpace,
  NoToneMapping,
  Object3D,
  OrthographicCamera,
  PCFShadowMap,
  PCFSoftShadowMap,
  PerspectiveCamera,
  RGBAFormat,
  Raycaster,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  VSMShadowMap,
  Vector2,
  Vector3,
  WebGLRenderer,
  // what the scene uses (as JSX, as geometry arguments, or directly)
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  FogExp2,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Points,
  PointsMaterial,
  Shape,
} from "three/src/Three.js";
