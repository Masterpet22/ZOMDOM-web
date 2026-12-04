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

    function mejora(sala, valor, anterior) {
        if (valor <= 0) return false;
        return anterior === 0 || (sala.startsWith("contrarreloj_") ? valor < anterior : valor > anterior);
    }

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
        let mejorConfirmado;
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
            const campo = sala.startsWith("contrarreloj_") ? "centesimas" : "puntos";
            mejorConfirmado = await firestore.runTransaction(db, async transaccion => {
                const documento = await transaccion.get(ref);
                const remoto = documento.data()?.[campo] ?? 0;
                if (!mejora(sala, local, remoto)) return remoto;
                transaccion.set(ref, { [campo]: local });
                return local;
            });
            if (mejora(sala, mejorConfirmado, records.get(sala))) {
                records.set(sala, mejorConfirmado);
                window["gml_Script_gmcallback_record_nube"]?.(null, null, sala, mejorConfirmado);
            }
        } catch (error) {
            console.warn("ZOMDOM conserva el récord local. Firebase:", error.code ?? error.message);
        } finally {
            sincronizando.delete(sala);
            if (records.get(sala) !== local && records.get(sala) !== mejorConfirmado) void sincronizar(sala);
        }
    }

    window.addEventListener("online", () => {
        for (const sala of records.keys()) void sincronizar(sala);
    });
    return (sala, valor) => {
        const anterior = records.get(sala) ?? 0;
        records.set(sala, mejora(sala, valor, anterior) ? valor : anterior);
        void sincronizar(sala);
        return 0;
    };
})();

function records_firebase_sincronizar(sala, puntos) {
    return sincronizarRecordZomdom(sala, puntos);
}
