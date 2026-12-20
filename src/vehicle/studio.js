import * as T from 'three';
const PI = Math.PI;
function softboxes() {
  const W = 768,
    H = 384,
    buf = new Float32Array(W * H * 4);
  const soft = (x, k) => 1 / (1 + Math.exp(T.MathUtils.clamp(x * k, -100, 100)));
  const rects = [
    // azimuth, elevation, half width, half height, radiance, tint
    [-1.065, 0.81, 0.413, 0.165, 5.9, [0.93, 0.965, 1]],
    [-0.286, 1.153, 0.62, 0.055, 3.4, [0.92, 0.98, 1]],
    [1.39, 0.38, 0.094, 0.68, 5.6, [0.86, 0.93, 1]],
    [1.186, 0.376, 0.038, 0.65, 2.2, [0.8, 0.89, 1]],
    [2.24, 0.91, 0.52, 0.173, 5.2, [0.89, 0.96, 1]],
    [-2.54, 0.19, 0.077, 0.55, 5.35, [0.81, 0.88, 1]],
    [-2.404, 0.12, 0.014, 0.64, 4.05, [0.81, 0.88, 1]],
    [0.485, 0.53, 0.379, 0.108, 2.4, [1, 0.956, 0.87]],
    [-1.518, 0.146, 0.075, 0.43, 2.25, [0.77, 0.905, 1]],
    [3.02, 0.25, 0.69, 0.044, 2.9, [0.67, 0.796, 1]],
    [0.011, -0.047, 0.68, 0.028, 1.15, [0.9, 0.96, 1]],
  ];
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const az = (i / W - 0.5) * 2 * PI,
        el = (j / H - 0.5) * PI;
      const ground = 0.059 + 0.031 * Math.cos(el * 4);
      const a = ground + 0.108 * soft(0.054 - el, 39) + 0.25 * Math.pow(Math.max(0, Math.sin(el)), 2);
      let r = a * 0.899,
        g = a * 0.922,
        b = a;
      for (let [s, t, w, h, i, c] of rects) {
        let u = Math.abs(s - az);
        u = Math.min(u, 2 * PI - u);
        let k = soft(u - w, 128) * soft(Math.abs(el - t) - h, 180) * i;
        r += k * c[0];
        g += k * c[1];
        b += k * c[2];
      }
      buf.set([r, g, b, 1], (j * W + i) * 4);
    }
  const tx = new T.DataTexture(buf, W, H, T.RGBAFormat, T.FloatType);
  tx.mapping = T.EquirectangularReflectionMapping;
  tx.needsUpdate = true;
  return tx;
}
export function studio(renderer, scene, car) {
  const pm = new T.PMREMGenerator(renderer);
  const env = softboxes();
  const target = pm.fromEquirectangular(env);
  scene.environment = target.texture;
  env.dispose();
  pm.dispose();
  scene.environmentIntensity = 0.88;
  const sun = (x, y, z, p, col) => {
    const l = new T.DirectionalLight(col, p);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  };
  const key = sun(-3, 7, 4, 1.76, 0xfff7ef);
  sun(2.1, 3.4, -6.3, 1.59, 0xc2dbff);
  sun(4, 2.8, 4, 0.55, 0xd3dcff);
  scene.add(new T.HemisphereLight(0xd3e4ff, 0x80777b, 0.24));
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, {
    left: -3.68,
    right: 3.68,
    top: 3.68,
    bottom: -3.68,
    near: 0.1,
    far: 20,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00036;
  key.shadow.normalBias = 0.009;
  key.shadow.radius = 3;
  const cn = document.createElement('canvas');
  cn.width = cn.height = 768;
  const ctx = cn.getContext('2d');
  ctx.translate(384, 384);
  ctx.scale(96, 96);
  const shadow = (x, z, w, h, a, core = 0.35) => {
    ctx.save();
    ctx.translate(x, z);
    ctx.scale(w, h);
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, 'rgba(0,0,0,' + a + ')');
    gr.addColorStop(core, 'rgba(0,0,0,' + a * 0.84 + ')');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  shadow(0, 0, 2.19, 3.49, 0.74, 0.52);
  shadow(0, 0, 1.33, 3.11, 0.9, 0.58);
  shadow(0, 2.26, 1.58, 0.777, 0.83, 0.46);
  shadow(0, -1.75, 2.125, 1.14, 0.8, 0.47);
  for (let s of [-1, 1]) {
    shadow(s * 0.86, -0.519, 0.86, 1.364, 0.87);
    for (let [x, z, w] of [
      [1.318, -1.695, 0.56],
      [1.055, 0.777, 0.347],
      [1.055, 1.364, 0.347],
    ]) {
      shadow(s * x, z, w * 0.97, w * 0.87, 0.91, 0.23);
      shadow(s * x, z, w * 0.67, w * 0.376, 1, 0.53);
    }
  }
  const shadowMap = new T.CanvasTexture(cn);
  // Render from the mirrored lens off-screen for the brushed floor. While the camera is
  // moving, omit that pass so that only the car itself needs to be drawn.
  const reflection = new T.WebGLRenderTarget(512, 384, {
    type: T.UnsignedByteType,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    generateMipmaps: true,
  });
  const params = {
    contact: { value: shadowMap },
    refl: { value: reflection.texture },
    display: { value: new T.Vector2(1, 1) },
    mirrorAmount: { value: 1 },
    paintMarks: { value: 0 },
    bright: { value: 0 },
  };
  const finish = new T.ShaderMaterial({
    uniforms: params,
    depthWrite: true,
    toneMapped: false,
    vertexShader: `
  varying vec3 world;
  void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}
  `,
    fragmentShader: `
  uniform sampler2D contact;uniform sampler2D refl;uniform vec2 display;
  uniform float mirrorAmount;uniform float paintMarks;uniform float bright;
  varying vec3 world;
  float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
  void main(){
   vec2 point=world.xz,screen=gl_FragCoord.xy/display;
   float radius=length(point);
   float shade=texture2D(contact,point*vec2(.125,-.125)+.5).a;
   float pool=exp(-.039*dot(point,point));
   float key=exp(-.045*dot(point-vec2(2.,-3.),point-vec2(2.,-3.)));
   vec3 c=vec3(.058,.073,.106)+pool*vec3(.177,.189,.212)+vec3(.135,.132,.139)*key;
   c=mix(c,vec3(.589,.614,.651)+pool*.195+key*.19,bright);
   float grain=hash(gl_FragCoord.xy)-.5;
   float blur=clamp(1.92+(radius-1.2)*.61,1.3,4.3);
   vec2 uv=vec2(screen.x,1.-screen.y);
   vec4 mirrored=textureLod(refl,uv+grain*.0015,blur);
   c=mix(c,sqrt(max(mirrored.rgb,vec3(0.)))*.95,.128*mirrored.a*mirrorAmount);
   c*=1.-.87*shade;
   float rad=length(point),angle=atan(point.y,point.x);
   float thick=min(.035,fwidth(rad));
   float rim=1.-smoothstep(.0025,.0025+thick,abs(rad-3.276));
   float arc=1.-smoothstep(.007,.007+thick,abs(rad-3.311));
   float unit=abs(fract(angle*60./3.14159265+.5)-.5);
   float dash=(1.-smoothstep(.043,.066,unit))*(1.-smoothstep(.027,.028+thick,abs(rad-3.224)));
   c+=paintMarks*(1.-2.*bright)*(.089*rim+.1*dash+.21*arc*smoothstep(.938,.94,cos(4.*angle+.2)))*vec3(.65,.812,1.);
   c+=grain*(.012+.009*pool);
   gl_FragColor=vec4(c,1.);
  }`,
  });
  const floor = new T.Mesh(new T.PlaneGeometry(160, 160), finish);
  floor.rotation.x = -PI * 0.5;
  floor.position.y = -0.004;
  scene.add(floor);
  scene.background = new T.Color(0x0f131b);
  const lens = new T.PerspectiveCamera(),
    flip = new T.Matrix4().makeScale(1, -1, 1);
  function render(camera, still = true) {
    camera.updateMatrixWorld(true);
    renderer.getDrawingBufferSize(params.display.value);
    if (still && camera.position.y > 0.08) {
      const sc = Math.min(1, 1080 / params.display.value.x, 780 / params.display.value.y);
      reflection.setSize(
        Math.round(params.display.value.x * sc),
        Math.round(params.display.value.y * sc),
      );
      lens.copy(camera);
      lens.matrixAutoUpdate = false;
      lens.matrix.copy(flip).multiply(camera.matrixWorld).multiply(flip);
      lens.matrixWorldNeedsUpdate = true;
      lens.projectionMatrix.elements[9] *= -1;
      lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
      floor.visible = false;
      const bg = scene.background;
      scene.background = null;
      renderer.setRenderTarget(reflection);
      renderer.setClearColor(0, 0);
      renderer.render(scene, lens);
      renderer.setRenderTarget(null);
      floor.visible = true;
      scene.background = bg;
      params.mirrorAmount.value = 1;
    } else params.mirrorAmount.value = 0;
    renderer.render(scene, camera);
  }
  return { floor, key, render, params };
}
