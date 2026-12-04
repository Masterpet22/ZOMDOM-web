const sincronizarRecordZomdom = (() => {
    const sdk = "https://www.gstatic.com/firebasejs/13.4.0/";
    const config = {
        projectId: "zomdom-arcade",
        appId: "1:846043353501:web:d4e9db623e34f36a9d9f74",
        apiKey: "AIzaSyAUF45dro05YJJn7pYNjqGM5nuhTjnO42U",
        authDomain: "zomdom-arcade.firebaseapp.com"
    };
    const records = new Map();
    const sincronizando = new Set();
    let conexion;
    let inicioAnonimo;

    async function conectar() {
        const [appSDK, authSDK, firestore] = await Promise.all([
            import(sdk + "firebase-app.js"),
            import(sdk + "firebase-auth.js"),
            import(sdk + "firebase-firestore.js")
        ]);
        const app = appSDK.initializeApp(config, "zomdom-records");
        const auth = authSDK.getAuth(app);
        await auth.authStateReady();
        return { auth, authSDK, firestore, db: firestore.getFirestore(app) };
    }

    async function sincronizar(sala) {
        if (!navigator.onLine || sincronizando.has(sala)) return;
        const local = records.get(sala);
        sincronizando.add(sala);
        try {
            conexion ??= conectar().catch(error => {
                conexion = undefined;
                throw error;
            });
            const { auth, authSDK, firestore, db } = await conexion;
            if (!auth.currentUser && local === 0) return;
            let usuario = auth.currentUser;
            if (!usuario) {
                inicioAnonimo ??= authSDK.signInAnonymously(auth).finally(() => {
                    inicioAnonimo = undefined;
                });
                usuario = (await inicioAnonimo).user;
            }

            const ref = firestore.doc(db, "jugadores", usuario.uid, "records", sala);
            const mejor = await firestore.runTransaction(db, async transaccion => {
                const documento = await transaccion.get(ref);
                const remoto = documento.data()?.puntos ?? 0;
                if (local > remoto) transaccion.set(ref, { puntos: local });
                return Math.max(local, remoto);
            });
            if (mejor > local) {
                window["gml_Script_gmcallback_record_nube"]?.(null, null, sala, mejor);
            }
        } catch (error) {
            console.warn("ZOMDOM conserva el récord local. Firebase:", error.code ?? error.message);
        } finally {
            sincronizando.delete(sala);
            if (records.get(sala) > local) void sincronizar(sala);
        }
    }

    window.addEventListener("online", () => {
        for (const sala of records.keys()) void sincronizar(sala);
    });
    return (sala, puntos) => {
        records.set(sala, Math.max(puntos, records.get(sala) ?? 0));
        void sincronizar(sala);
        return 0;
    };
})();

function records_firebase_sincronizar(sala, puntos) {
    return sincronizarRecordZomdom(sala, puntos);
}
