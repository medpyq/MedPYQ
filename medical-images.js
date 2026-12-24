(() => {
    'use strict';
    const selector = '.question-content img, .deck-scroll-area img, .ud-stem img, .ud-option img, #ud-expl-box img, .post-table img, #front-content img, #back-content img, img.q-img, img.ud-img';
    let dialog, stage, enlarged, zoomButton, source;
    function prepare(root) {
        if (!(root instanceof Element || root instanceof Document)) return;
        const images = [...root.querySelectorAll(selector)];
        if (root instanceof Element && root.matches(selector)) images.unshift(root);
        for (const image of images) {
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
        enlarged.src = image.currentSrc || image.src;
        dialog.showModal();
    }
    document.addEventListener('click', event => {
        const image = event.target instanceof Element ? event.target.closest('img') : null;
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
        for (const record of records) for (const node of record.addedNodes) prepare(node);
    }).observe(document.body, {childList:true, subtree:true});
})();
