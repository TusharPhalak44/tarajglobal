import * as THREE from 'three'

const CANVAS_ID = 'taraj-christmas-canvas'

function createSoftFlakeTexture() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
  grad.addColorStop(0, 'rgba(255,255,255,0.95)')
  grad.addColorStop(0.45, 'rgba(225,245,255,0.55)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  const tex = new THREE.CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

function createCrystalGeometry() {
  const group = new THREE.BufferGeometry()
  // Build a merged 6-arm crystal from 3 thin crossed bars
  const bar1 = new THREE.BoxGeometry(10, 1.4, 1.4)
  const bar2 = bar1.clone().rotateZ(Math.PI / 3)
  const bar3 = bar1.clone().rotateZ(-Math.PI / 3)

  const geometries = [bar1, bar2, bar3]
  const positions = []
  const normals = []

  for (const g of geometries) {
    const nonIndexed = g.toNonIndexed()
    positions.push(...nonIndexed.attributes.position.array)
    normals.push(...nonIndexed.attributes.normal.array)
    nonIndexed.dispose()
    g.dispose()
  }

  group.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  group.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return group
}

function buildBellsAndBow() {
  const root = new THREE.Group()

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffd15c,
    roughness: 0.22,
    metalness: 0.82,
  })
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xd62828,
    roughness: 0.3,
    metalness: 0.1,
  })

  const makeBell = () => {
    const bell = new THREE.Group()
    const body = new THREE.Mesh(new THREE.CylinderGeometry(5, 11, 16, 16), goldMat)
    body.position.y = -8
    const rim = new THREE.Mesh(new THREE.TorusGeometry(10.5, 1.8, 10, 20), goldMat)
    rim.rotation.x = Math.PI / 2
    rim.position.y = -16
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(2.8, 12, 12), goldMat)
    clapper.position.y = -17
    bell.add(body, rim, clapper)
    return bell
  }

  const leftBell = makeBell()
  leftBell.position.set(-8, 0, 0)
  leftBell.rotation.z = 0.18

  const rightBell = makeBell()
  rightBell.position.set(8, 0, 0)
  rightBell.rotation.z = -0.18

  // Red bow at top
  const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 12), redMat)
  const bowLeft = new THREE.Mesh(new THREE.TorusGeometry(6, 2.2, 10, 16), redMat)
  bowLeft.position.set(-7, 2, 2)
  bowLeft.scale.set(1.2, 0.8, 0.6)
  const bowRight = bowLeft.clone()
  bowRight.position.set(7, 2, 2)

  root.add(leftBell, rightBell, bowCenter, bowLeft, bowRight)
  root.userData = { leftBell, rightBell }
  return root
}

function buildChristmasTree() {
  const root = new THREE.Group()

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.7 })
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.35, metalness: 0.05 })
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.7,
    roughness: 0.2,
    metalness: 0.7,
  })

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 12, 12), trunkMat)
  trunk.position.y = -34
  root.add(trunk)

  const tiers = [
    { r: 22, h: 24, y: -18 },
    { r: 17, h: 22, y: -2 },
    { r: 12, h: 18, y: 12 },
  ]
  tiers.forEach((t) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 18), leafMat)
    cone.position.y = t.y
    root.add(cone)
  })

  const star = new THREE.Mesh(new THREE.OctahedronGeometry(5.5, 0), starMat)
  star.position.y = 24
  root.add(star)

  // Blinking lights
  const lightColors = [0xef4444, 0xfacc15, 0x38bdf8, 0x4ade80]
  const lights = []
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 4
    const t = i / 10
    const y = -22 + t * 36
    const radius = 18 * (1 - t * 0.65)
    const mat = new THREE.MeshStandardMaterial({
      color: lightColors[i % lightColors.length],
      emissive: lightColors[i % lightColors.length],
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 10), mat)
    bulb.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
    root.add(bulb)
    lights.push({ bulb, phase: i * 0.7 })
  }

  root.userData = { lights, star }
  return root
}

function buildSantaAndSleigh() {
  const root = new THREE.Group()

  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.22, metalness: 0.12 })
  const darkRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.28, metalness: 0.1 })
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.18, metalness: 0.88 })
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.4 })
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xf87171, roughness: 0.4 })
  const brownMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.42 })
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 })

  // Sleigh with curved gold runners
  const sleigh = new THREE.Group()
  const runnerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-28, 2, 0),
    new THREE.Vector3(-22, 0, 0),
    new THREE.Vector3(20, 0, 0),
    new THREE.Vector3(30, 8, 0),
    new THREE.Vector3(26, 14, 0),
  ])
  const runnerGeo = new THREE.TubeGeometry(runnerCurve, 24, 1.6, 8, false)
  const runner1 = new THREE.Mesh(runnerGeo, goldMat)
  runner1.position.z = 10
  const runner2 = runner1.clone()
  runner2.position.z = -10

  // Runner struts
  for (const sx of [-16, 12]) {
    for (const sz of [-10, 10]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 7, 8), goldMat)
      strut.position.set(sx, 3.5, sz)
      sleigh.add(strut)
    }
  }

  // Glossy sleigh body + gold trim + backrest
  const body = new THREE.Mesh(new THREE.BoxGeometry(44, 15, 22), redMat)
  body.position.y = 12
  const trim = new THREE.Mesh(new THREE.BoxGeometry(46, 2.2, 23.5), goldMat)
  trim.position.y = 19.5
  const back = new THREE.Mesh(new THREE.BoxGeometry(10, 24, 22), darkRedMat)
  back.position.set(-18, 19, 0)
  back.rotation.z = 0.14
  const frontDash = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 16, 16, 1, false, 0, Math.PI), redMat)
  frontDash.rotation.z = Math.PI / 2
  frontDash.rotation.y = Math.PI / 2
  frontDash.position.set(20, 15, 0)

  // Warm front lantern
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(2.8, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.4 })
  )
  lantern.position.set(27, 20, 0)

  // Gift sack + wrapped presents
  const sack = new THREE.Mesh(new THREE.SphereGeometry(10, 14, 14), brownMat)
  sack.scale.set(1, 1.25, 0.95)
  sack.position.set(-10, 24, 0)
  const gift1 = new THREE.Mesh(
    new THREE.BoxGeometry(7, 7, 7),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.25 })
  )
  gift1.position.set(-13, 33, 4)
  gift1.rotation.set(0.2, 0.4, 0.1)
  const gift2 = new THREE.Mesh(
    new THREE.BoxGeometry(6, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.25 })
  )
  gift2.position.set(-7, 32, -4)
  gift2.rotation.set(-0.2, -0.3, 0.2)

  sleigh.add(runner1, runner2, body, trim, back, frontDash, lantern, sack, gift1, gift2)

  // Detailed Santa
  const santa = new THREE.Group()
  santa.position.set(7, 22, 0)
  const torso = new THREE.Mesh(new THREE.SphereGeometry(9.5, 16, 16), redMat)
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 9.6, 2.5, 16), darkMat)
  belt.position.y = -1
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 1.5), goldMat)
  buckle.position.set(9.2, -1, 0)
  const furCollar = new THREE.Mesh(new THREE.TorusGeometry(6.5, 1.8, 10, 18), whiteMat)
  furCollar.rotation.x = Math.PI / 2
  furCollar.position.y = 7.5

  const head = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 16), skinMat)
  head.position.y = 12.5
  const cheekL = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 8), cheekMat)
  cheekL.position.set(5, 11.8, 2.6)
  const cheekR = cheekL.clone()
  cheekR.position.z = -2.6
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 8), darkMat)
  eyeL.position.set(5.4, 13.6, 1.9)
  const eyeR = eyeL.clone()
  eyeR.position.z = -1.9

  const beard = new THREE.Mesh(new THREE.SphereGeometry(5.6, 14, 14), whiteMat)
  beard.scale.set(0.95, 1.2, 0.85)
  beard.position.set(3.2, 9, 0)

  const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(5.8, 1.5, 10, 18), whiteMat)
  hatBrim.rotation.x = Math.PI / 2
  hatBrim.position.y = 16.5
  const hat = new THREE.Mesh(new THREE.ConeGeometry(5.8, 12, 16), redMat)
  hat.position.set(-1, 21.5, 0)
  hat.rotation.z = 0.28
  const pom = new THREE.Mesh(new THREE.SphereGeometry(2.3, 10, 10), whiteMat)
  pom.position.set(-4, 27, 0)

  const wavingArm = new THREE.Group()
  wavingArm.position.set(3, 6, 8.5)
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 11, 10), redMat)
  sleeve.position.y = 5
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 2.2, 10), whiteMat)
  cuff.position.y = 10
  const glove = new THREE.Mesh(new THREE.SphereGeometry(2.4, 10, 10), darkMat)
  glove.position.y = 12
  wavingArm.add(sleeve, cuff, glove)
  wavingArm.rotation.z = -0.6

  santa.add(
    torso, belt, buckle, furCollar,
    head, cheekL, cheekR, eyeL, eyeR, beard,
    hatBrim, hat, pom, wavingArm
  )
  sleigh.add(santa)
  root.add(sleigh)

  // 5 Reindeer
  const reindeerList = []
  for (let i = 0; i < 5; i++) {
    const deer = new THREE.Group()
    const x = 52 + i * 30
    const z = (i % 2 === 0 ? 1 : -1) * (i === 4 ? 0 : 7)
    deer.position.set(x, 8, z)

    const dBody = new THREE.Mesh(new THREE.BoxGeometry(16, 8, 7), brownMat)
    const dHead = new THREE.Mesh(new THREE.SphereGeometry(4, 10, 10), brownMat)
    dHead.position.set(9, 6, 0)

    const antler1 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 7, 6), goldMat)
    antler1.position.set(8, 11, 2)
    antler1.rotation.z = -0.3
    const antler2 = antler1.clone()
    antler2.position.z = -2

    const legs = []
    for (let l = 0; l < 4; l++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 8, 8), darkMat)
      leg.position.set(l < 2 ? 5 : -5, -6, l % 2 === 0 ? 2.5 : -2.5)
      deer.add(leg)
      legs.push(leg)
    }

    // Leader has glowing red nose
    if (i === 4) {
      const nose = new THREE.Mesh(
        new THREE.SphereGeometry(2, 10, 10),
        new THREE.MeshStandardMaterial({
          color: 0xff0000,
          emissive: 0xff2222,
          emissiveIntensity: 1.5,
        })
      )
      nose.position.set(13, 6, 0)
      deer.add(nose)
    }

    deer.add(dBody, dHead, antler1, antler2)
    root.add(deer)
    reindeerList.push({ deer, legs, phase: i * 0.8 })
  }

  // Reins
  const reinGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(16, 22, 0),
    new THREE.Vector3(172, 14, 0),
  ])
  const rein = new THREE.Line(
    reinGeo,
    new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.75 })
  )
  root.add(rein)

  root.userData = { wavingArm, reindeerList }
  return root
}

function buildMerryChristmasRopeBanner() {
  const group = new THREE.Group()

  // Rope from top
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.4, metalness: 0.5 })
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 70, 8), ropeMat)
  rope.position.y = 35
  group.add(rope)

  // Canvas texture for crisp "Merry Christmas" text
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#b91c1c'
  ctx.fillRect(0, 0, 512, 128)
  ctx.strokeStyle = '#fbbf24'
  ctx.lineWidth = 8
  ctx.strokeRect(6, 6, 500, 116)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 46px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('Merry Christmas!', 256, 66)

  const tex = new THREE.CanvasTexture(c)
  tex.needsUpdate = true
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(170, 42, 6),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.1 })
  )
  plaque.position.y = -18
  group.add(plaque)

  return group
}

export function mountChristmasScene(initialPathname) {
  if (typeof window === 'undefined') return null
  if (document.getElementById(CANVAS_ID)) return null

  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
  } catch {
    return null
  }

  const canvas = renderer.domElement
  canvas.id = CANVAS_ID
  canvas.setAttribute('aria-hidden', 'true')
  Object.assign(canvas.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    width: '100vw',
    height: '100vh',
    pointerEvents: 'none',
    zIndex: '40',
    opacity: '0',
    transition: 'opacity 600ms ease-out',
  })
  document.body.appendChild(canvas)

  let width = window.innerWidth
  let height = window.innerHeight
  const isMobile = () => width < 768

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.setSize(width, height, false)

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(0, width, 0, -height, -1000, 1000)
  camera.position.z = 500

  // Soft key light + blue rim light
  scene.add(new THREE.AmbientLight(0xffffff, 0.75))
  const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.3)
  keyLight.position.set(200, 300, 400)
  scene.add(keyLight)
  const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.85)
  rimLight.position.set(-250, 100, -200)
  scene.add(rimLight)

  // 1. Snow (3 depth layers: instanced crystals + soft close flakes)
  const crystalCount = isMobile() ? 55 : 130
  const crystalGeo = createCrystalGeometry()
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  })
  const crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, crystalCount)
  scene.add(crystalMesh)

  const crystals = Array.from({ length: crystalCount }, (_, i) => ({
    x: Math.random() * width,
    y: Math.random() * height,
    z: -100 + (i % 3) * 60,
    speed: 24 + (i % 3) * 16 + Math.random() * 14,
    rot: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 1.4,
    scale: 0.45 + (i % 3) * 0.3,
  }))

  const closeCount = isMobile() ? 14 : 32
  const closePos = new Float32Array(closeCount * 3)
  const closeSpeeds = new Float32Array(closeCount)
  for (let i = 0; i < closeCount; i++) {
    closePos[i * 3] = Math.random() * width
    closePos[i * 3 + 1] = -Math.random() * height
    closePos[i * 3 + 2] = 150
    closeSpeeds[i] = 55 + Math.random() * 25
  }
  const closeGeo = new THREE.BufferGeometry()
  closeGeo.setAttribute('position', new THREE.BufferAttribute(closePos, 3))
  const closeTex = createSoftFlakeTexture()
  const closeMat = new THREE.PointsMaterial({
    size: 22,
    map: closeTex,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  })
  const closePoints = new THREE.Points(closeGeo, closeMat)
  scene.add(closePoints)

  // 2. Top-left Bells & Tree + Hanging Merry Christmas Rope Banner
  const bells = buildBellsAndBow()
  const tree = buildChristmasTree()
  const ropeBanner = buildMerryChristmasRopeBanner()
  scene.add(bells, tree, ropeBanner)

  // 3. Home Hero Santa & Sleigh
  const santaSleigh = buildSantaAndSleigh()
  scene.add(santaSleigh)

  // 4. Footer Snow Drift (low, translucent so footer text/links are never hidden)
  const footerMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.4,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  })
  const footerDrift = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 8), footerMat)
  scene.add(footerDrift)

  let currentPathname = initialPathname || '/'
  let activeCrystalCount = crystalCount
  let activeCloseCount = closeCount
  let rafId = null
  let paused = document.hidden
  let destroyed = false
  let lastTime = performance.now()
  let startTime = lastTime
  let lowFpsFrames = 0
  const dummy = new THREE.Object3D()

  const updateStaticPositions = () => {
    const mobile = isMobile()
    bells.position.set(mobile ? 28 : 44, -92, 60)
    bells.scale.setScalar(mobile ? 0.65 : 0.95)
    tree.visible = !mobile
    tree.position.set(44, -158, 60)
    tree.scale.setScalar(0.95)
    ropeBanner.position.set(mobile ? width - 95 : width - 135, -72, 70)
    ropeBanner.scale.setScalar(mobile ? 0.65 : 0.9)
  }
  updateStaticPositions()

  const onResize = () => {
    width = window.innerWidth
    height = window.innerHeight
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.setSize(width, height, false)
    camera.right = width
    camera.bottom = -height
    camera.updateProjectionMatrix()
    updateStaticPositions()
  }

  const onVisibilityChange = () => {
    paused = document.hidden
    if (!paused) {
      lastTime = performance.now()
    }
  }

  const destroy = () => {
    if (destroyed) return
    destroyed = true
    if (rafId !== null) cancelAnimationFrame(rafId)
    window.removeEventListener('resize', onResize)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    canvas.removeEventListener('webglcontextlost', onContextLost)
    try {
      crystalGeo.dispose()
      crystalMat.dispose()
      closeGeo.dispose()
      closeMat.dispose()
      closeTex.dispose()
      footerMat.dispose()
      renderer.dispose()
    } catch {
      // ignore
    }
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas)
  }

  const onContextLost = (e) => {
    e.preventDefault()
    destroy()
  }

  window.addEventListener('resize', onResize)
  document.addEventListener('visibilitychange', onVisibilityChange)
  canvas.addEventListener('webglcontextlost', onContextLost)

  // Fade in after all models are built
  requestAnimationFrame(() => {
    if (!destroyed) canvas.style.opacity = '1'
  })

  const animate = (now) => {
    if (destroyed) return
    rafId = requestAnimationFrame(animate)
    if (paused) return

    const dt = Math.min((now - lastTime) / 1000, 0.05)
    lastTime = now
    const elapsed = (now - startTime) / 1000

    // Adaptive FPS guard
    if (dt > 0.036) {
      lowFpsFrames++
      if (lowFpsFrames > 90) {
        if (activeCrystalCount > 25) {
          activeCrystalCount = Math.floor(activeCrystalCount * 0.5)
          crystalMesh.count = activeCrystalCount
          activeCloseCount = Math.floor(activeCloseCount * 0.5)
          closeGeo.setDrawRange(0, activeCloseCount)
          lowFpsFrames = 0
        } else {
          destroy()
          return
        }
      }
    } else {
      lowFpsFrames = Math.max(0, lowFpsFrames - 1)
    }

    const wind = Math.sin(elapsed * 0.45) * 18

    // 1. Update crystals
    for (let i = 0; i < activeCrystalCount; i++) {
      const c = crystals[i]
      c.y += c.speed * dt
      c.x += wind * dt
      c.rot += c.rotSpeed * dt
      if (c.y > height + 20) {
        c.y = -20
        c.x = Math.random() * width
      }
      if (c.x > width + 20) c.x = -20
      if (c.x < -20) c.x = width + 20

      dummy.position.set(c.x, -c.y, c.z)
      dummy.rotation.set(c.rot * 0.5, c.rot * 0.3, c.rot)
      dummy.scale.setScalar(c.scale)
      dummy.updateMatrix()
      crystalMesh.setMatrixAt(i, dummy.matrix)
    }
    crystalMesh.instanceMatrix.needsUpdate = true

    // Close blurred flakes
    const posArr = closeGeo.attributes.position.array
    for (let i = 0; i < activeCloseCount; i++) {
      posArr[i * 3] += wind * 1.3 * dt
      posArr[i * 3 + 1] -= closeSpeeds[i] * dt
      if (posArr[i * 3 + 1] < -height - 20) {
        posArr[i * 3 + 1] = 20
        posArr[i * 3] = Math.random() * width
      }
    }
    closeGeo.attributes.position.needsUpdate = true

    // 2. Bells, Tree & Hanging Merry Christmas Rope Banner
    bells.rotation.z = Math.sin(elapsed * 2.2) * 0.1
    const dropProgress = Math.min(elapsed / 1.4, 1)
    const easeDrop = 1 - Math.pow(1 - dropProgress, 3)
    const mobile = isMobile()
    const targetY = -72
    ropeBanner.position.y = 40 + (targetY - 40) * easeDrop + Math.sin(elapsed * 2.5) * 4
    ropeBanner.rotation.z = Math.sin(elapsed * 1.8) * 0.06
    if (tree.visible) {
      tree.rotation.y = elapsed * 0.4
      tree.userData.lights.forEach(({ bulb, phase }) => {
        bulb.material.emissiveIntensity = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(elapsed * 3.5 + phase))
      })
    }

    // 3. Home Hero Santa & Sleigh (continuous 11s loop, larger scale)
    const isHome = currentPathname === '/' || currentPathname === ''
    const heroEl = isHome ? document.querySelector('main section') : null
    if (heroEl) {
      const rect = heroEl.getBoundingClientRect()
      if (rect.bottom > 0 && rect.top < height) {
        santaSleigh.visible = true
        const p = (elapsed % 11) / 11
        const x = -280 + p * (width + 560)
        const y = -(rect.bottom - 42) + Math.sin(elapsed * 4) * 5
        santaSleigh.position.set(x, y, 120)
        santaSleigh.scale.setScalar(mobile ? 0.95 : 1.45)
        santaSleigh.userData.wavingArm.rotation.z = -0.6 + Math.sin(elapsed * 8) * 0.45
        santaSleigh.userData.reindeerList.forEach(({ deer, legs, phase }) => {
          deer.position.y = 8 + Math.sin(elapsed * 9 + phase) * 2.5
          legs.forEach((leg, idx) => {
            leg.rotation.z = Math.sin(elapsed * 12 + phase + idx * Math.PI * 0.5) * 0.45
          })
        })
      } else {
        santaSleigh.visible = false
      }
    } else {
      santaSleigh.visible = false
    }

    // 4. Footer snow drift (builds over ~9s up to 12px, never hides footer content)
    const footerEl = document.querySelector('footer')
    if (footerEl) {
      const fRect = footerEl.getBoundingClientRect()
      if (fRect.top < height && fRect.bottom > 0) {
        const build = Math.min(elapsed / 9, 1)
        const driftH = Math.max(1, build * 12)
        footerDrift.visible = true
        footerDrift.scale.set(width, driftH, 1)
        footerDrift.position.set(width / 2, -(Math.min(fRect.bottom, height) - driftH / 2), 90)
      } else {
        footerDrift.visible = false
      }
    } else {
      footerDrift.visible = false
    }

    renderer.render(scene, camera)
  }

  rafId = requestAnimationFrame(animate)

  return {
    setRoute(pathname) {
      currentPathname = pathname || '/'
    },
    destroy,
  }
}
