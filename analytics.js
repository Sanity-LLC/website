// =============================================
// Website analytics — PostHog, privacy-minimal
// =============================================
// What this does: counts page views and five named actions on sanity-app.com.
// What it must never do (the Privacy Policy promises each of these — keep them true):
//   - keep anything on the visitor's device (no cookies, nothing left in localStorage or
//     sessionStorage). Measured 2026-12-21: at startup the SDK writes two throwaway
//     localStorage keys to test that storage works ('__mplssupport__', 'test') and deletes
//     them in the same instant; nothing else is written. Re-measure after an SDK upgrade.
//   - record what anyone types into the forms, or any session replay
//   - run for a visitor who sends Global Privacy Control or Do Not Track
//   - send any event that is not on the ALLOWED list below
//
// How the guarantees are held:
//   - The SDK is the official posthog-js "no-external" build, vendored in /vendor and
//     pinned by a Subresource Integrity hash, so script-src stays 'self' and the
//     browser refuses the file if a single byte changes. It never downloads more code.
//   - persistence:'memory' keeps the visitor id in page memory only. It is random,
//     regenerated on every page load, and never written to the device.
//   - before_send is default-deny: an event whose name is not in ALLOWED is dropped,
//     so no project-level toggle in PostHog can start a new kind of capture here.
//   - The PostHog project has "Discard client IP data" ON: PostHog uses the IP once to
//     estimate city/region/country and does not store the IP.
//
// To upgrade the SDK: download the new posthog-js npm tarball, copy
// dist/array.no-external.js to /vendor/posthog-<version>.no-external.js, then update
// SDK_SRC and SDK_SRI together (openssl dgst -sha384 -binary <file> | openssl base64 -A).
//
// The token below is PostHog's public, write-only project key (the same one the iOS
// app ships). It can send events; it cannot read any data.
(function () {
    'use strict';

    var LIVE_HOST = 'sanity-app.com';
    var TOKEN = 'phc_pdhUGyxD4WCKeUf94ZDuZ6htzff55qiNDjfSnX6dbwbi';
    var API_HOST = 'https://us.i.posthog.com';
    var SDK_SRC = '/vendor/posthog-1.467.3.no-external.js';
    var SDK_SRI = 'sha384-3UjbvJ9OZKrB0SYE7Ni5giYk0Q0Lh2qzZ/rBzgZtHNaSYtOV+7kg49tM8mp40qUV';

    // Default-deny: the only events this site is allowed to send.
    var ALLOWED = [
        '$pageview',
        '$pageleave',
        'website_download_clicked',
        'website_social_clicked',
        'website_city_request_submitted',
        'website_support_submitted',
        'website_dashboard_load_failed'
    ];

    var host = window.location.hostname;
    var isLive = host === LIVE_HOST;
    // Local dry run: the SDK starts, every event is printed to the console and dropped.
    var isDryRun = host === 'localhost' || host === '127.0.0.1';
    if (!isLive && !isDryRun) return;

    // Privacy signals: do nothing at all, and do not even download the SDK.
    var nav = window.navigator || {};
    if (nav.globalPrivacyControl === true) return;
    if (nav.doNotTrack === '1' || window.doNotTrack === '1' || nav.msDoNotTrack === '1') return;

    var ready = false;
    var pending = [];
    var MAX_PENDING = 20;

    function track(name, props) {
        if (ALLOWED.indexOf(name) === -1 || name.charAt(0) === '$') return;
        if (ready) {
            window.posthog.capture(name, props || {});
        } else if (pending.length < MAX_PENDING) {
            pending.push([name, props || {}]);
        }
    }

    // app.js announces outcomes (never form contents) with a 'sanity:track' event.
    document.addEventListener('sanity:track', function (e) {
        var d = e && e.detail;
        if (d && typeof d.name === 'string') track(d.name, d.props);
    });

    // Outbound links. Delegated because the home-page social links are rendered later.
    document.addEventListener('click', function (e) {
        var el = e.target;
        var a = el && el.closest ? el.closest('a[href]') : null;
        if (!a) return;
        var href = a.getAttribute('href') || '';
        if (href.indexOf('apps.apple.com') !== -1) {
            track('website_download_clicked', { placement: a.classList.contains('nav-download') ? 'nav' : 'page' });
        } else if (href.indexOf('instagram.com') !== -1) {
            track('website_social_clicked', { network: 'instagram' });
        } else if (href.indexOf('tiktok.com') !== -1) {
            track('website_social_clicked', { network: 'tiktok' });
        }
    }, true);

    function start() {
        var ph = window.posthog;
        if (!ph || typeof ph.init !== 'function') return;
        ph.init(TOKEN, {
            api_host: API_HOST,
            defaults: '2026-06-25',

            // Nothing is written to the device; the visitor id lives in page memory.
            persistence: 'memory',
            person_profiles: 'never',

            // Page views only (the site is a single page that changes its address).
            capture_pageview: 'history_change',
            capture_pageleave: true,
            disable_scroll_properties: true,   // no scroll-depth measurement
            disable_capture_url_hashes: true,
            mask_personal_data_properties: true,

            // Everything else is off, here as well as by the build and the CSP.
            autocapture: false,
            rageclick: false,
            capture_heatmaps: false,
            enable_heatmaps: false,
            capture_dead_clicks: false,
            capture_performance: false,
            capture_exceptions: false,
            disable_session_recording: true,
            enable_recording_console_log: false,
            disable_surveys: true,
            disable_conversations: true,
            disable_web_experiments: true,
            advanced_disable_flags: true,
            advanced_disable_toolbar_metrics: true,
            opt_in_site_apps: false,
            disable_external_dependency_loading: true,
            respect_dnt: true,

            before_send: function (event) {
                if (!event || ALLOWED.indexOf(event.event) === -1) return null;
                if (!isLive) {
                    if (window.console && console.log) console.log('[analytics dry run]', event.event, event.properties);
                    return null;
                }
                return event;
            },

            loaded: function () {
                ready = true;
                for (var i = 0; i < pending.length; i++) window.posthog.capture(pending[i][0], pending[i][1]);
                pending = [];
            }
        });
    }

    function loadSdk() {
        var s = document.createElement('script');
        s.src = SDK_SRC;
        s.integrity = SDK_SRI;
        s.async = true;
        s.onload = start;
        document.head.appendChild(s);
    }

    // After the page has finished loading, so analytics never competes with the content.
    if (document.readyState === 'complete') loadSdk();
    else window.addEventListener('load', loadSdk);
})();
