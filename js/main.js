// WebXR静電気力学習アプリケーション

class ElectrostaticForceApp {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.charges = [];
        this.forceVectors = [];
        this.controller1 = null;
        this.controller2 = null;
        this.isVRMode = false;
        
        this.init();
    }
    
    init() {
        this.setupScene();
        this.setupLighting();
        this.setupCharges();
        this.setupVR();
        this.setupEventListeners();
        this.animate();
        
        // 読み込み完了
        document.getElementById('loading').style.display = 'none';
    }
    
    setupScene() {
        // シーンの作成
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000011);
        
        // カメラの作成
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(0, 1.6, 3);
        
        // レンダラーの作成
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.xr.enabled = true;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        
        document.getElementById('container').appendChild(this.renderer.domElement);
        
        // グリッドの追加
        const gridHelper = new THREE.GridHelper(10, 10, 0x444444, 0x444444);
        gridHelper.position.y = -0.5;
        this.scene.add(gridHelper);
        
        // 軸ヘルパーの追加
        const axesHelper = new THREE.AxesHelper(2);
        axesHelper.position.set(-4, 0, -4);
        this.scene.add(axesHelper);
    }
    
    setupLighting() {
        // 環境光
        const ambientLight = new THREE.AmbientLight(0x404040, 0.4);
        this.scene.add(ambientLight);
        
        // 方向光
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(5, 10, 5);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        this.scene.add(directionalLight);
        
        // ポイントライト
        const pointLight = new THREE.PointLight(0x00ffff, 0.5, 10);
        pointLight.position.set(0, 3, 0);
        this.scene.add(pointLight);
    }
    
    setupCharges() {
        // 正電荷の作成
        const positiveCharge = this.createCharge(1, 0xff4444, new THREE.Vector3(-2, 1, 0));
        this.charges.push(positiveCharge);
        this.scene.add(positiveCharge.group);
        
        // 負電荷の作成
        const negativeCharge = this.createCharge(-1, 0x4444ff, new THREE.Vector3(2, 1, 0));
        this.charges.push(negativeCharge);
        this.scene.add(negativeCharge.group);
        
        // 力のベクトルを計算・表示
        this.updateForces();
    }
    
    createCharge(charge, color, position) {
        const group = new THREE.Group();
        
        // 電荷の球体
        const geometry = new THREE.SphereGeometry(0.2, 32, 32);
        const material = new THREE.MeshPhongMaterial({ 
            color: color,
            transparent: true,
            opacity: 0.8,
            shininess: 100
        });
        const sphere = new THREE.Mesh(geometry, material);
        sphere.castShadow = true;
        sphere.receiveShadow = true;
        group.add(sphere);
        
        // 電荷のラベル
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = 128;
        canvas.height = 64;
        context.fillStyle = 'white';
        context.font = 'bold 24px Arial';
        context.textAlign = 'center';
        context.fillText(charge > 0 ? '+' : '−', 64, 40);
        
        const texture = new THREE.CanvasTexture(canvas);
        const spriteMaterial = new THREE.SpriteMaterial({ map: texture });
        const sprite = new THREE.Sprite(spriteMaterial);
        sprite.scale.set(0.5, 0.25, 1);
        sprite.position.y = 0.4;
        group.add(sprite);
        
        // 電場の可視化（パーティクル）
        const particleGeometry = new THREE.BufferGeometry();
        const particleCount = 50;
        const positions = new Float32Array(particleCount * 3);
        
        for (let i = 0; i < particleCount; i++) {
            const angle = (i / particleCount) * Math.PI * 2;
            const radius = 0.5 + Math.random() * 1.5;
            positions[i * 3] = Math.cos(angle) * radius;
            positions[i * 3 + 1] = (Math.random() - 0.5) * 0.5;
            positions[i * 3 + 2] = Math.sin(angle) * radius;
        }
        
        particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const particleMaterial = new THREE.PointsMaterial({
            color: color,
            size: 0.02,
            transparent: true,
            opacity: 0.6,
            blending: THREE.AdditiveBlending
        });
        const particles = new THREE.Points(particleGeometry, particleMaterial);
        group.add(particles);
        
        group.position.copy(position);
        
        return {
            group: group,
            charge: charge,
            position: position,
            sphere: sphere,
            particles: particles
        };
    }
    
    updateForces() {
        // 既存の力ベクトルを削除
        this.forceVectors.forEach(vector => {
            this.scene.remove(vector);
        });
        this.forceVectors = [];
        
        const k = 8.99e9; // クーロン定数（実際の値を10^6で割った値）
        const scale = 0.001; // 表示用スケール
        
        for (let i = 0; i < this.charges.length; i++) {
            for (let j = i + 1; j < this.charges.length; j++) {
                const charge1 = this.charges[i];
                const charge2 = this.charges[j];
                
                const r = charge1.position.distanceTo(charge2.position);
                const force = k * Math.abs(charge1.charge * charge2.charge) / (r * r);
                
                // 力の方向ベクトル
                const direction = new THREE.Vector3().subVectors(charge1.position, charge2.position).normalize();
                
                // 引力か斥力かを判定
                const isRepulsive = (charge1.charge * charge2.charge) > 0;
                
                if (isRepulsive) {
                    // 斥力：電荷から離れる方向
                    const vector1 = this.createForceVector(charge1.position, direction, force * scale, 0xff0000);
                    const vector2 = this.createForceVector(charge2.position, direction.clone().negate(), force * scale, 0xff0000);
                    this.scene.add(vector1);
                    this.scene.add(vector2);
                    this.forceVectors.push(vector1, vector2);
                } else {
                    // 引力：電荷に向かう方向
                    const vector1 = this.createForceVector(charge1.position, direction.clone().negate(), force * scale, 0x00ff00);
                    const vector2 = this.createForceVector(charge2.position, direction, force * scale, 0x00ff00);
                    this.scene.add(vector1);
                    this.scene.add(vector2);
                    this.forceVectors.push(vector1, vector2);
                }
                
                // 力の大きさをコンソールに表示
                console.log(`電荷間の力: ${force.toExponential(2)} N, 距離: ${r.toFixed(2)} m`);
            }
        }
    }
    
    createForceVector(origin, direction, magnitude, color) {
        const geometry = new THREE.ConeGeometry(0.05, magnitude, 8);
        const material = new THREE.MeshBasicMaterial({ color: color });
        const arrow = new THREE.Mesh(geometry, material);
        
        // 矢印の向きを設定
        arrow.lookAt(origin.clone().add(direction));
        arrow.rotateX(Math.PI / 2);
        
        // 矢印の位置を設定
        arrow.position.copy(origin).add(direction.clone().multiplyScalar(0.3));
        
        return arrow;
    }
    
    setupVR() {
        // WebXRサポートをチェック
        if ('xr' in navigator) {
            navigator.xr.isSessionSupported('immersive-vr').then((supported) => {
                if (supported) {
                    const button = document.getElementById('vr-button');
                    button.disabled = false;
                    button.onclick = () => this.enterVR();
                } else {
                    console.log('WebXR VRモードはサポートされていません');
                }
            });
        }
        
        // コントローラーの設定
        this.controller1 = this.renderer.xr.getController(0);
        this.controller1.addEventListener('selectstart', this.onSelectStart.bind(this));
        this.controller1.addEventListener('selectend', this.onSelectEnd.bind(this));
        this.scene.add(this.controller1);
        
        this.controller2 = this.renderer.xr.getController(1);
        this.controller2.addEventListener('selectstart', this.onSelectStart.bind(this));
        this.controller2.addEventListener('selectend', this.onSelectEnd.bind(this));
        this.scene.add(this.controller2);
        
        // コントローラーの可視化
        const controllerGeometry = new THREE.BoxGeometry(0.1, 0.1, 0.2);
        const controllerMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
        
        const controllerMesh1 = new THREE.Mesh(controllerGeometry, controllerMaterial);
        this.controller1.add(controllerMesh1);
        
        const controllerMesh2 = new THREE.Mesh(controllerGeometry, controllerMaterial);
        this.controller2.add(controllerMesh2);
    }
    
    enterVR() {
        this.renderer.xr.getSession().then(() => {
            this.isVRMode = true;
            document.getElementById('info').style.display = 'none';
        });
    }
    
    onSelectStart(event) {
        const controller = event.target;
        
        // レイキャスティングで電荷を選択
        const raycaster = new THREE.Raycaster();
        const tempMatrix = new THREE.Matrix4();
        tempMatrix.identity().extractRotation(controller.matrixWorld);
        
        raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
        raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
        
        const intersects = raycaster.intersectObjects(this.charges.map(charge => charge.sphere));
        
        if (intersects.length > 0) {
            const selectedCharge = this.charges.find(charge => charge.sphere === intersects[0].object);
            if (selectedCharge) {
                controller.userData.selectedCharge = selectedCharge;
                selectedCharge.sphere.material.emissive.setHex(0x444444);
            }
        }
    }
    
    onSelectEnd(event) {
        const controller = event.target;
        
        if (controller.userData.selectedCharge) {
            controller.userData.selectedCharge.sphere.material.emissive.setHex(0x000000);
            controller.userData.selectedCharge = null;
        }
    }
    
    setupEventListeners() {
        window.addEventListener('resize', this.onWindowResize.bind(this));
        
        // マウスでの電荷操作（非VRモード用）
        let isDragging = false;
        let selectedCharge = null;
        const mouse = new THREE.Vector2();
        const raycaster = new THREE.Raycaster();
        
        this.renderer.domElement.addEventListener('mousedown', (event) => {
            if (this.isVRMode) return;
            
            mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
            mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
            
            raycaster.setFromCamera(mouse, this.camera);
            const intersects = raycaster.intersectObjects(this.charges.map(charge => charge.sphere));
            
            if (intersects.length > 0) {
                selectedCharge = this.charges.find(charge => charge.sphere === intersects[0].object);
                isDragging = true;
                selectedCharge.sphere.material.emissive.setHex(0x444444);
            }
        });
        
        this.renderer.domElement.addEventListener('mousemove', (event) => {
            if (!isDragging || !selectedCharge || this.isVRMode) return;
            
            mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
            mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
            
            raycaster.setFromCamera(mouse, this.camera);
            const intersects = raycaster.intersectObject(new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial()));
            
            if (intersects.length > 0) {
                const newPosition = intersects[0].point;
                newPosition.y = 1;
                selectedCharge.position.copy(newPosition);
                selectedCharge.group.position.copy(newPosition);
                this.updateForces();
            }
        });
        
        this.renderer.domElement.addEventListener('mouseup', () => {
            if (selectedCharge) {
                selectedCharge.sphere.material.emissive.setHex(0x000000);
            }
            isDragging = false;
            selectedCharge = null;
        });
    }
    
    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
    
    animate() {
        this.renderer.setAnimationLoop(() => {
            this.render();
        });
    }
    
    render() {
        // VRモードでのコントローラー操作
        if (this.isVRMode) {
            [this.controller1, this.controller2].forEach(controller => {
                if (controller.userData.selectedCharge) {
                    const position = new THREE.Vector3();
                    position.setFromMatrixPosition(controller.matrixWorld);
                    controller.userData.selectedCharge.position.copy(position);
                    controller.userData.selectedCharge.group.position.copy(position);
                }
            });
            
            this.updateForces();
        }
        
        // パーティクルのアニメーション
        this.charges.forEach(charge => {
            const positions = charge.particles.geometry.attributes.position;
            const time = Date.now() * 0.001;
            
            for (let i = 0; i < positions.count; i++) {
                const angle = (i / positions.count) * Math.PI * 2 + time;
                const radius = 0.5 + Math.sin(time + i * 0.1) * 0.3;
                positions.setXYZ(
                    i,
                    Math.cos(angle) * radius,
                    (Math.random() - 0.5) * 0.5,
                    Math.sin(angle) * radius
                );
            }
            positions.needsUpdate = true;
        });
        
        this.renderer.render(this.scene, this.camera);
    }
}

// アプリケーションの開始
window.addEventListener('load', () => {
    new ElectrostaticForceApp();
});