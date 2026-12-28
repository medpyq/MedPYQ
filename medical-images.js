(() => {
    'use strict';
    const selector = '.question-content img, .deck-scroll-area img, .ud-stem img, .ud-option img, #ud-expl-box img, .post-table img, #front-content img, #back-content img, img.q-img, img.ud-img';
    let dialog, stage, enlarged, zoomButton, source;
    const pagesBase = 'https://medpyq.github.io/assets/';
    const cdnBase = 'https://cdn.jsdelivr.net/gh/medpyq/assets@main/';
    const routes = new WeakMap();

    // Only normalize our own asset repository; third-party and local URLs stay untouched.
    function assetUrls(value) {
        if (typeof value !== 'string') return null;
        let parsed;
        try { parsed = new URL(value, document.baseURI); } catch { return null; }
        if (parsed.username || parsed.password) return null;
        let path;
        if (parsed.origin === 'https://medpyq.github.io' && parsed.pathname.startsWith('/assets/')) {
            path = parsed.pathname.slice('/assets/'.length);
        } else if (parsed.origin === 'https://cdn.jsdelivr.net' &&
                   parsed.pathname.startsWith('/gh/medpyq/assets@main/')) {
            path = parsed.pathname.slice('/gh/medpyq/assets@main/'.length);
        } else return null;
        if (!path || !/\.(?:webp|jpe?g|png|gif|svg|avif|bmp|ico)$/i.test(path)) return null;
        const suffix = path + parsed.search + parsed.hash;
        return {cdn: cdnBase + suffix, pages: pagesBase + suffix};
    }

    function routeImage(image) {
        const original = image.getAttribute('src');
        const links = assetUrls(original);
        if (!links) { routes.delete(image); return; }
        const prior = routes.get(image);
        if (prior?.cdn === links.cdn) return;
        routes.set(image, {...links, triedFallback: false});
        if (original !== links.cdn) image.src = links.cdn;
        const anchor = image.closest('a.img-link');
        if (anchor && assetUrls(anchor.getAttribute('href'))?.cdn === links.cdn) {
            anchor.href = links.cdn;
        }
    }

    // Run before the legacy document-level broken-image handlers hide the image.
    window.addEventListener('error', event => {
        const image = event.target;
        if (!(image instanceof HTMLImageElement) || image !== enlarged && !image.matches(selector)) return;
        const current = image.getAttribute('src');
        const links = assetUrls(current);
        if (!links || current !== links.cdn) return;
        const prior = routes.get(image);
        if (prior?.cdn === links.cdn && prior.triedFallback) return;
        routes.set(image, {...links, triedFallback: true});
        event.stopImmediatePropagation();
        image.src = links.pages;
    }, true);
    function prepare(root) {
        if (!(root instanceof Element || root instanceof Document)) return;
        const images = [...root.querySelectorAll(selector)];
        if (root instanceof Element && root.matches(selector)) images.unshift(root);
        for (const image of images) {
            routeImage(image);
            if (!image.hasAttribute('tabindex') && !image.closest('a,button')) {
                image.tabIndex = 0;
                image.setAttribute('role', 'button');
                image.setAttribute('aria-label', (image.alt || 'Medical image') + ' — enlarge');
            }
            const p = image.closest('p');
            if (p && !p.textContent.trim() && p.querySelectorAll('img').length === 1) {
                p.classList.add('medpyq-image-paragraph');
                const previous = p.previousElementSibling;
                if (previous?.tagName === 'P' && !previous.textContent.trim() &&
                    !previous.querySelector('img,svg,video,iframe,table,object,canvas,input,button,a')) {
                    previous.classList.add('medpyq-image-spacer');
                }
            }
        }
    }
    function fit() {
        stage.classList.remove('is-zoomed');
        enlarged.style.width = '';
        enlarged.style.height = '';
        zoomButton.textContent = 'Zoom in';
        stage.scrollTop = stage.scrollLeft = 0;
    }
    function createViewer() {
        dialog = document.createElement('dialog');
        dialog.className = 'medpyq-image-viewer';
        dialog.setAttribute('aria-label', 'Medical image viewer');
        dialog.innerHTML = '<div class="medpyq-image-toolbar"><span>Medical image</span><button type="button" data-zoom>Zoom in</button><button type="button" data-close>Close ×</button></div><div class="medpyq-image-stage"><img alt=""></div>';
        document.body.append(dialog);
        stage = dialog.querySelector('.medpyq-image-stage');
        enlarged = stage.querySelector('img');
        zoomButton = dialog.querySelector('[data-zoom]');
        dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
        zoomButton.addEventListener('click', () => {
            if (stage.classList.contains('is-zoomed')) return fit();
            const width = Math.max(enlarged.naturalWidth, enlarged.getBoundingClientRect().width * 2);
            stage.classList.add('is-zoomed');
            enlarged.style.width = width + 'px';
            enlarged.style.height = 'auto';
            zoomButton.textContent = 'Fit image';
        });
        // Pinch in the existing viewer without modifying source URLs or resolution.
        let pinch=null;
        const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
        stage.addEventListener('touchstart',event=>{
            if(event.touches.length!==2)return;
            pinch={distance:distance(event.touches),width:enlarged.getBoundingClientRect().width,fit:Math.min(enlarged.naturalWidth||stage.clientWidth,stage.clientWidth)};
        },{passive:true});
        stage.addEventListener('touchmove',event=>{
            if(!pinch||event.touches.length!==2)return;
            event.preventDefault();
            const width=Math.max(pinch.fit,Math.min(pinch.fit*5,pinch.width*distance(event.touches)/Math.max(1,pinch.distance)));
            stage.classList.add('is-zoomed');enlarged.style.width=width+'px';enlarged.style.height='auto';zoomButton.textContent='Fit image';
        },{passive:false});
        stage.addEventListener('touchend',()=>{pinch=null;});
        stage.addEventListener('touchcancel',()=>{pinch=null;});
        dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
        dialog.addEventListener('close', () => { fit(); enlarged.removeAttribute('src'); source?.focus({preventScroll:true}); });
    }
    function open(image) {
        if (!image.currentSrc && !image.getAttribute('src')) return;
        if (!('HTMLDialogElement' in window) || !HTMLDialogElement.prototype.showModal) {
            window.open(image.currentSrc || image.src, '_blank', 'noopener');
            return;
        }
        if (!dialog) createViewer();
        source = image;
        fit();
        enlarged.alt = image.alt || 'Medical image';
        routes.delete(enlarged);
        enlarged.style.removeProperty('display');
        enlarged.src = image.currentSrc || image.src;
        dialog.showModal();
    }
    document.addEventListener('click', event => {
        const image = event.target instanceof Element
            ? event.target.closest('img') || event.target.closest('a.img-link')?.querySelector('img')
            : null;
        if (!image?.matches(selector)) return;
        event.preventDefault();
        event.stopPropagation();
        open(image);
    }, true);
    document.addEventListener('keydown', event => {
        if (!['Enter', ' '].includes(event.key)) return;
        const target = event.target;
        if (!(target instanceof Element) || !target.matches(selector)) return;
        event.preventDefault();
        event.stopPropagation();
        open(target);
    }, true);
    prepare(document);
    new MutationObserver(records => {
        for (const record of records) {
            if (record.type === 'attributes' && record.target.matches(selector)) routeImage(record.target);
            else for (const node of record.addedNodes) prepare(node);
        }
    }).observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['src']});
})();
