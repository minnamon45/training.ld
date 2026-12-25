import { auth, DB } from './database.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";
import { canAccessPage, isUserAdmin, PAGE_REGISTRY } from './permissions.js';

(function () {
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    const isPublic = Boolean(PAGE_REGISTRY[currentPage]?.public);

    function emitUserReady(profile) {
        window.LD_USER = profile;
        try {
            localStorage.setItem('role', isUserAdmin(profile) ? 'admin' : 'user');
            localStorage.setItem('userRole', isUserAdmin(profile) ? 'admin' : 'user');
        } catch {}
        window.dispatchEvent(new CustomEvent('ld:user-ready', { detail: profile }));
    }

    onAuthStateChanged(auth, async (user) => {
        if (!user && !isPublic) { window.location.replace('login.html'); return; }
        if (user && currentPage === 'login.html') { window.location.replace('index.html'); return; }
        if (!user) return;

        const sKey = `ld_user_profile_${user.uid}`;
        let profile = null;
        try { const cached = sessionStorage.getItem(sKey); if (cached) profile = JSON.parse(cached); } catch {}

        if (!profile) {
            try {
                const docData = await DB.get('users', user.uid);
                profile = {
                    uid: user.uid, id: user.uid,
                    email: user.email || docData?.email || '',
                    displayName: docData?.displayName || docData?.name || user.displayName || (user.email ? user.email.split('@')[0] : 'مستخدم'),
                    department: docData?.department || '',
                    role: docData?.role || 'user',
                    active: docData?.active !== false,
                    permissionsConfigured: Boolean(docData?.permissionsConfigured),
                    permissions: Array.isArray(docData?.permissions) ? docData.permissions : [],
                    allowedPages: Array.isArray(docData?.allowedPages) ? docData.allowedPages : [],
                    deniedPages: Array.isArray(docData?.deniedPages) ? docData.deniedPages : []
                };
                profile.isAdmin = isUserAdmin(profile);
                try { sessionStorage.setItem(sKey, JSON.stringify(profile)); } catch {}
            } catch (err) {
                profile = {
                    uid: user.uid, id: user.uid, email: user.email || '',
                    displayName: user.email?.split('@')[0] || 'مستخدم',
                    role: 'user', active: true, permissions: [], allowedPages: [], deniedPages: [],
                    isAdmin: isUserAdmin({ uid: user.uid })
                };
            }
        }

        if (profile.active === false) {
            sessionStorage.removeItem(sKey);
            alert('⛔ تم إيقاف هذا الحساب مؤقتاً. يرجى التواصل مع مدير النظام.');
            await signOut(auth);
            window.location.replace('login.html');
            return;
        }

        if (!isPublic && !canAccessPage(profile, currentPage)) {
            const pageTitle = PAGE_REGISTRY[currentPage]?.title || currentPage;
            alert(`⛔ غير مصرح لك بالدخول إلى صفحة (${pageTitle}).\nيرجى مراجعة مدير النظام لمنحك الصلاحية.`);
            window.location.replace('index.html');
            return;
        }

        emitUserReady(profile);
    });
})();
