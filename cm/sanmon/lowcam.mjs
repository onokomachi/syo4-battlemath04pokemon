// 出だしの カットだけ：ぼうけんの 3D の カメラと 空の色を、撮るときに 上書きする（ゲームの ファイルは 変えない）
export async function hijack(g) {
  await g.eval(async () => {
    const src = await (await fetch('/components/adventure/field/FieldScene.tsx')).text();
    const url = src.match(/from "(\/node_modules\/\.vite\/deps\/three\.js[^"]*)"/)[1];
    const THREE = await import(/* @vite-ignore */ url);
    const terr = await import(/* @vite-ignore */ '/components/adventure/field/terrain.ts');
    const seed = terr.seedOf('ketaba');
    const ground = (x, z) => terr.heightAt(x, z, seed, 46);
    const camUpd = THREE.Camera.prototype.updateMatrixWorld;
    THREE.PerspectiveCamera.prototype.updateMatrixWorld = function (force) {
      const c = window.__cmCam, a = window.__adv;
      if (c && a) {
        const gy = ground(a.x, a.z);
        this.position.set(a.x + c.dx, gy + c.dy, a.z + c.dz);
        this.lookAt(a.x + c.lx, gy + c.ly, a.z + c.lz);
        if (this.fov !== c.fov) { this.fov = c.fov; this.updateProjectionMatrix(); }
      }
      return camUpd.call(this, force);
    };
    // 夕焼け：空・霧・光・雲の色
    const C = (h) => new THREE.Color(h);
    const sceneUpd = THREE.Object3D.prototype.updateMatrixWorld;
    THREE.Scene.prototype.updateMatrixWorld = function (force) {
      if (window.__cmCam && this.fog) {
        this.fog.color.set('#e8926a'); this.fog.near = 20; this.fog.far = 78;
        this.traverse((o) => {
          const m = o.material;
          if (m?.uniforms?.top && m.uniforms.bottom) { m.uniforms.top.value.setRGB(0.26, 0.24, 0.52); m.uniforms.bottom.value.setRGB(1.0, 0.74, 0.45); }
          else if (m && m.isMeshBasicMaterial && m.fog === false && o.geometry?.type === 'SphereGeometry') { m.color.set('#ffc4a0'); m.opacity = 0.6; }
          if (o.isDirectionalLight) { o.color.set('#ff9448'); o.intensity = 2.8; o.position.set(-45, 22, -30); }
          if (o.isHemisphereLight) { o.color.set('#ffb488'); o.groundColor.set('#3a2f55'); o.intensity = 1.25; }
          if (o.isAmbientLight) { o.color.set('#b08ac0'); o.intensity = 0.55; }
        });
        if (!this.userData.sun) {
          // 地平線の ちかくの 夕日
          const disc = (r, col, op) => { const d = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color: C(col), transparent: true, opacity: op, fog: false, depthWrite: false })); d.position.set(-110, 58, -300); d.renderOrder = -900; return d; };
          const sun = new THREE.Group(); sun.add(disc(40, '#ffc070', 0.16), disc(25, '#ffd28a', 0.3), disc(15, '#fff0c0', 1));
          this.userData.sun = sun; this.add(sun); sun.updateMatrixWorld(true);
        }
      }
      return sceneUpd.call(this, force);
    };
  });
}
export const lerpCam = (a, b, p) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] + (b[k] - a[k]) * p]));
