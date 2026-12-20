// Shared between the list and the map, so both narrow to the same people.
var JIIT = { filter: { query: '', branch: '', stale: '', keys: null } };

// Search and branch alone: this is what the map draws.
JIIT.matchesSearch = function (text, branchValue, staleValue) {
    var query = JIIT.filter.query;
    var branch = JIIT.filter.branch;
    var stale = JIIT.filter.stale;
    var matchesQuery = !query || (text || '').indexOf(query) !== -1;
    var matchesBranch = !branch || (branch === '__none' ? branchValue === '' : branchValue === branch);
    var matchesStale = !stale || (staleValue || '') === stale;
    return matchesQuery && matchesBranch && matchesStale;
};

// What the list shows: the same, plus a place picked on the map if there is one.
JIIT.matches = function (text, branchValue, key, staleValue) {
    if (!JIIT.matchesSearch(text, branchValue, staleValue)) return false;
    if (JIIT.filter.keys && JIIT.filter.keys.indexOf(key) === -1) return false;
    return true;
};

(function () {
    var rows = Array.prototype.slice.call(document.querySelectorAll('.row'));
    var search = document.getElementById('search');
    var chips = Array.prototype.slice.call(document.querySelectorAll('.chip[data-branch]'));
    var staleChips = Array.prototype.slice.call(document.querySelectorAll('.chip[data-stale]'));
    var shown = document.getElementById('shown');
    var empty = document.getElementById('empty');
    var query = '';
    var branch = '';
    var stale = '';

    function apply() {
        var count = 0;
        JIIT.filter.query = query;
        JIIT.filter.branch = branch;
        JIIT.filter.stale = stale;
        rows.forEach(function (row) {
            var visible = JIIT.matches(row.getAttribute('data-search'), row.getAttribute('data-branch') || '', row.getAttribute('data-key') || '', row.getAttribute('data-stale') || '');
            row.hidden = !visible;
            if (visible) count++;
        });
        if (shown) shown.textContent = count === rows.length ? String(rows.length) : count + ' of ' + rows.length;
        if (empty) empty.hidden = count > 0;
        updateFilters();
        document.dispatchEvent(new Event('listfilter'));
    }

    // The filters sit behind one closed control, so the page reads as the list
    // and the map first. The control says what is on, and opens itself when
    // something is applied - from a tap, a shared link or a map pick.
    var filtersBox = document.getElementById('filters');
    var filtersCount = document.getElementById('filters-count');

    function activeFilters() {
        var active = [];
        if (query) active.push('search');
        if (branch) active.push('branch');
        if (stale) active.push('record');
        if (JIIT.filter.keys && JIIT.filter.keys.length) active.push('map');
        return active;
    }

    function updateFilters() {
        var active = activeFilters();
        if (filtersCount) {
            filtersCount.textContent = active.length ? String(active.length) : '';
            filtersCount.hidden = !active.length;
        }
        if (filtersBox) {
            filtersBox.classList.toggle('has-active', active.length > 0);
            if (active.length) filtersBox.open = true;
        }
    }

    JIIT.updateFilters = updateFilters;
    JIIT.apply = apply;

    if (search) {
        search.addEventListener('input', function (event) {
            query = event.target.value.trim().toLowerCase();
            apply();
        });
    }

    chips.forEach(function (chip) {
        chip.addEventListener('click', function () {
            chips.forEach(function (other) { other.classList.remove('is-on'); });
            chip.classList.add('is-on');
            branch = chip.getAttribute('data-branch') || '';
            apply();
        });
    });

    staleChips.forEach(function (chip) {
        chip.addEventListener('click', function () {
            staleChips.forEach(function (other) { other.classList.remove('is-on'); });
            chip.classList.add('is-on');
            stale = chip.getAttribute('data-stale') || '';
            apply();
        });
    });

    // A filtered view is shareable: ?branch=Information%20Technology&q=noida
    (function () {
        var params = new URLSearchParams(window.location.search);
        var wantedBranch = params.get('branch');
        var wantedQuery = params.get('q');
        var wantedStale = params.get('stale');
        if (wantedQuery) {
            query = wantedQuery.trim().toLowerCase();
            if (search) search.value = wantedQuery;
        }
        if (wantedBranch !== null) {
            branch = wantedBranch;
            chips.forEach(function (chip) {
                chip.classList.toggle('is-on', (chip.getAttribute('data-branch') || '') === branch);
            });
        }
        if (wantedStale) {
            stale = wantedStale;
            staleChips.forEach(function (chip) {
                chip.classList.toggle('is-on', (chip.getAttribute('data-stale') || '') === stale);
            });
        }
        if (wantedQuery || wantedBranch !== null || wantedStale) apply();
    })();

    Array.prototype.forEach.call(document.querySelectorAll('.az-key'), function (key) {
        key.addEventListener('click', function () {
            var letter = key.getAttribute('data-letter');
            var target = rows.filter(function (row) {
                return !row.hidden && (row.getAttribute('data-name') || '').toUpperCase().indexOf(letter) === 0;
            })[0];
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });
})();

// The map: pins that share a spot pile into one numbered cluster, and clicking
// a cluster zooms in until the pins it stood for separate.
(function () {
    var frame = document.querySelector('[data-map]');
    if (!frame) return;
    var svg = frame.querySelector('svg');
    var circles = Array.prototype.slice.call(frame.querySelectorAll('circle.pin'));
    if (!svg || !circles.length) return;

    var W = 1000;
    var H = 500;
    var MIN_W = 40;
    var CLUSTER_PX = 28;
    var view = { x0: 0, y0: 0, w: W };

    function project(lat, lng) {
        return { x: ((lng + 180) / 360) * W, y: ((90 - lat) / 180) * H };
    }

    var places = [];
    (function () {
        var byKey = {};
        circles.forEach(function (circle) {
            var lat = parseFloat(circle.getAttribute('data-lat'));
            var lng = parseFloat(circle.getAttribute('data-lng'));
            if (isNaN(lat) || isNaN(lng)) return;
            var key = lat.toFixed(3) + ',' + lng.toFixed(3);
            var place = circle.getAttribute('data-place') || '';
            var metro = circle.getAttribute('data-metro') || '';
            var region = circle.getAttribute('data-region') === '1';
            var spot = byKey[key];
            if (spot) {
                spot.people.push(circle);
                spot.region = spot.region && region;
                if (!spot.metro && metro) spot.metro = metro;
                if (spot.labels.indexOf(place) === -1) spot.labels.push(place);
            } else {
                var point = project(lat, lng);
                spot = byKey[key] = { x: point.x, y: point.y, region: region, metro: metro, labels: [place], people: [circle] };
                places.push(spot);
            }
        });
        places.sort(function (a, b) { return b.people.length - a.people.length; });
    })();

    function shortPlace(label) {
        return String(label || '').split(',')[0].trim();
    }

    // One name for a set of places: the metro if they all sit in the same one,
    // the place itself if there is only one, otherwise nothing and the caller
    // says how many places it covers.
    function nameForPlaces(list) {
        if (list.length === 1) return shortPlace(list[0].labels.join(' / '));
        var metro = list[0].metro || '';
        if (!metro) return '';
        for (var i = 1; i < list.length; i++) {
            if ((list[i].metro || '') !== metro) return '';
        }
        return metro;
    }

    function visiblePeople(place) {
        return place.people.filter(function (circle) {
            return JIIT.matchesSearch(circle.getAttribute('data-search'), circle.getAttribute('data-branch') || '', circle.getAttribute('data-stale') || '');
        });
    }

    function keysOf(cluster) {
        var keys = [];
        cluster.places.forEach(function (place) {
            visiblePeople(place).forEach(function (circle) {
                var key = circle.getAttribute('data-key') || '';
                if (keys.indexOf(key) === -1) keys.push(key);
            });
        });
        return keys;
    }

    var staticPins = svg.querySelector('.pins');
    if (staticPins) staticPins.style.display = 'none';

    var overlay = document.createElement('div');
    overlay.className = 'map-pins';
    frame.appendChild(overlay);

    var zoom = document.createElement('div');
    zoom.className = 'map-zoom';
    zoom.innerHTML = '<button type="button" aria-label="Zoom in">+</button>' +
        '<button type="button" aria-label="Zoom out">&minus;</button>' +
        '<button type="button" aria-label="Show the whole world">Reset</button>';
    frame.appendChild(zoom);
    var zoomInButton = zoom.children[0];
    var zoomOutButton = zoom.children[1];
    var resetButton = zoom.children[2];

    function boxWidth() { return frame.clientWidth || 600; }

    function clamp(next) {
        var w = Math.min(W, Math.max(MIN_W, next.w));
        var h = w / 2;
        return {
            w: w,
            x0: Math.min(W - w, Math.max(0, next.x0)),
            y0: Math.min(H - h, Math.max(0, next.y0))
        };
    }

    function zoomAt(factor, fx, fy) {
        var cx = view.x0 + fx * view.w;
        var cy = view.y0 + fy * (view.w / 2);
        var w = Math.min(W, Math.max(MIN_W, view.w / factor));
        view = clamp({ w: w, x0: cx - fx * w, y0: cy - fy * (w / 2) });
        applyView();
    }

    function fitPlaces(group) {
        var xs = group.map(function (p) { return p.x; });
        var ys = group.map(function (p) { return p.y; });
        var minX = Math.min.apply(null, xs);
        var maxX = Math.max.apply(null, xs);
        var minY = Math.min.apply(null, ys);
        var maxY = Math.max.apply(null, ys);
        var padX = Math.max((maxX - minX) * 0.4, 8);
        var padY = Math.max((maxY - minY) * 0.4, 8);
        var w = Math.max((maxX - minX) + 2 * padX, ((maxY - minY) + 2 * padY) * 2);
        view = clamp({ w: w, x0: (minX + maxX) / 2 - w / 2, y0: (minY + maxY) / 2 - w / 4 });
        applyView();
    }

    var picked = null;

    var pill = document.createElement('div');
    pill.className = 'map-pick';
    pill.innerHTML = '<span class="map-pick-count"></span><button type="button">Clear</button>';
    pill.hidden = true;
    frame.appendChild(pill);
    var pillCount = pill.querySelector('.map-pick-count');
    pill.querySelector('button').addEventListener('click', function () { clearPick(); });

    var pickedName = '';
    var pickedPlaces = 0;

    function updatePill() {
        if (!picked || !picked.length) {
            pill.hidden = true;
            return;
        }
        var howMany = picked.length === 1 ? '1 person' : picked.length + ' people';
        var text;
        if (pickedName) text = pickedName + ' \u00b7 ' + howMany;
        else if (pickedPlaces > 1) text = howMany + ' in ' + pickedPlaces + ' places';
        else text = howMany + ' from the map';
        pillCount.textContent = text;
        pill.hidden = false;
    }

    function pick(keys, list) {
        picked = keys.slice();
        pickedName = list ? nameForPlaces(list) : '';
        pickedPlaces = list ? list.length : 0;
        JIIT.filter.keys = picked;
        JIIT.fromMap = true;
        JIIT.apply();
        JIIT.fromMap = false;
        updatePill();
        if (JIIT.updateFilters) JIIT.updateFilters();
    }

    function clearPick() {
        if (!picked) return;
        picked = null;
        pickedName = '';
        pickedPlaces = 0;
        JIIT.filter.keys = null;
        JIIT.fromMap = true;
        JIIT.apply();
        JIIT.fromMap = false;
        updatePill();
        if (JIIT.updateFilters) JIIT.updateFilters();
    }

    function render() {
        var width = boxWidth();
        var height = width / 2;
        var scale = width / view.w;
        var clusters = [];
        places.forEach(function (place) {
            if (!visiblePeople(place).length) return;
            var sx = (place.x - view.x0) * scale;
            var sy = (place.y - view.y0) * scale;
            if (sx < -30 || sy < -30 || sx > width + 30 || sy > height + 30) return;
            var near = null;
            for (var i = 0; i < clusters.length; i++) {
                if (Math.hypot(clusters[i].x - sx, clusters[i].y - sy) < CLUSTER_PX) { near = clusters[i]; break; }
            }
            if (near) near.places.push(place);
            else clusters.push({ x: sx, y: sy, places: [place] });
        });

        overlay.innerHTML = '';
        clusters.forEach(function (cluster) {
            var total = cluster.places.reduce(function (n, p) { return n + visiblePeople(p).length; }, 0);
            var spot = cluster.places[0];
            var single = cluster.places.length === 1 && visiblePeople(spot).length === 1;
            var named = nameForPlaces(cluster.places);
            var otherPlaces = 0;
            if (!named) {
                // A cluster that is mostly one metro still gets named for it,
                // with the odd place outside it said out loud.
                var byMetro = {};
                cluster.places.forEach(function (place) {
                    if (!place.metro) return;
                    (byMetro[place.metro] = byMetro[place.metro] || []).push(place);
                });
                var bestMetro = '';
                var bestPeople = 0;
                Object.keys(byMetro).forEach(function (name) {
                    var n = byMetro[name].reduce(function (a, place) { return a + visiblePeople(place).length; }, 0);
                    if (n > bestPeople) { bestPeople = n; bestMetro = name; }
                });
                if (bestMetro && bestPeople >= 3 && total > 0 && bestPeople / total >= 0.7) {
                    named = bestMetro;
                    otherPlaces = cluster.places.length - byMetro[bestMetro].length;
                }
            }
            var label = named
                ? named + (otherPlaces ? ' and ' + otherPlaces + (otherPlaces === 1 ? ' other place' : ' other places') : '') + ', ' + total + (total === 1 ? ' person' : ' people')
                : total + ' people in ' + cluster.places.length + ' places';
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'map-pin' + (single ? (spot.region ? ' region' : '') : ' cluster');
            button.style.left = (cluster.x / width) * 100 + '%';
            button.style.top = (cluster.y / height) * 100 + '%';
            button.setAttribute('aria-label', label);
            button.title = label;
            button.innerHTML = single
                ? '<span class="map-pin-dot"></span>'
                : '<span class="map-pin-count">' + total + '</span>';
            var clusterKeys = keysOf(cluster);
            var isPicked = picked && picked.length === clusterKeys.length &&
                clusterKeys.every(function (key) { return picked.indexOf(key) !== -1; });
            if (isPicked) button.classList.add('is-picked');
            button.addEventListener('click', function () {
                if (isPicked) {
                    clearPick();
                    return;
                }
                if (single && view.w < W - 0.5) {
                    pick(clusterKeys, cluster.places);
                    return;
                }
                fitPlaces(cluster.places);
                pick(clusterKeys, cluster.places);
            });
            overlay.appendChild(button);
        });
    }

    function applyView() {
        svg.setAttribute('viewBox', view.x0 + ' ' + view.y0 + ' ' + view.w + ' ' + (view.w / 2));
        var atWorld = view.w >= W - 0.5;
        resetButton.disabled = atWorld;
        zoomOutButton.disabled = atWorld;
        render();
    }

    zoomInButton.addEventListener('click', function () { zoomAt(1.8, 0.5, 0.5); });
    zoomOutButton.addEventListener('click', function () { clearPick(); zoomAt(1 / 1.8, 0.5, 0.5); });
    resetButton.addEventListener('click', function () {
        clearPick();
        view = { x0: 0, y0: 0, w: W };
        applyView();
    });

    var drag = null;
    frame.addEventListener('pointerdown', function (event) {
        if (event.target.closest('button')) return;
        drag = { px: event.clientX, py: event.clientY, x0: view.x0, y0: view.y0 };
        if (frame.setPointerCapture) frame.setPointerCapture(event.pointerId);
    });
    frame.addEventListener('pointermove', function (event) {
        if (!drag) return;
        var perPixel = view.w / Math.max(boxWidth(), 1);
        view = clamp({ w: view.w, x0: drag.x0 - (event.clientX - drag.px) * perPixel, y0: drag.y0 - (event.clientY - drag.py) * perPixel });
        applyView();
    });
    frame.addEventListener('pointerup', function () { drag = null; });
    frame.addEventListener('pointercancel', function () { drag = null; });
    frame.addEventListener('wheel', function (event) {
        event.preventDefault();
        var rect = frame.getBoundingClientRect();
        if (event.deltaY > 0) clearPick();
        zoomAt(event.deltaY < 0 ? 1.25 : 0.8, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    }, { passive: false });
    frame.addEventListener('dblclick', function (event) {
        var rect = frame.getBoundingClientRect();
        zoomAt(2, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    });
    window.addEventListener('resize', render);

    // When the list narrows, the map narrows with it. If the people left are
    // outside the current view, go back to the whole world so they are visible.
    document.addEventListener('listfilter', function () {
        if (JIIT.fromMap) {
            applyView();
            return;
        }
        var outside = places.some(function (place) {
            if (!visiblePeople(place).length) return false;
            return place.x < view.x0 || place.x > view.x0 + view.w ||
                place.y < view.y0 || place.y > view.y0 + view.w / 2;
        });
        if (outside) view = { x0: 0, y0: 0, w: W };
        applyView();
    });

    applyView();
})();

// Share button on a person page: the native share sheet where the browser has
// one, otherwise copy the link and say so.
(function () {
    var button = document.querySelector('[data-share]');
    if (!button) return;
    button.addEventListener('click', function () {
        var data = {
            title: button.getAttribute('data-share-title') || document.title,
            text: button.getAttribute('data-share-text') || '',
            url: location.href
        };
        if (navigator.share) {
            navigator.share(data).catch(function () {});
            return;
        }
        var done = function () {
            var was = button.textContent;
            button.textContent = 'Link copied';
            setTimeout(function () { button.textContent = was; }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(location.href).then(done, function () {});
        } else {
            window.prompt('Copy this link', location.href);
        }
    });
})();

// "Fix this info": opens a correction mail to Instinct with the row's details
// already filled in. The address is put together here from pieces, so it is
// not written anywhere in the page or in the repository.
(function () {
    var links = Array.prototype.slice.call(document.querySelectorAll('[data-fix-info]'));
    if (!links.length) return;
    var parts = ['5saa8w', 'mail', 'instinct', 'com'];
    var address = parts[0] + '@' + parts.slice(1).join('.');
    links.forEach(function (link) {
        var name = link.getAttribute('data-fix-name') || '';
        var branch = link.getAttribute('data-fix-branch') || 'not recorded';
        var page = link.getAttribute('data-fix-page') || location.href;
        var need = link.getAttribute('data-fix-need') || 'Tell us what is wrong on this row and what it should say.';
        var subject = 'Correction: ' + name + ' - JIIT 2001-2005 alumni list';
        var body = 'Hello,\n\n' +
            'I would like to correct this entry in the JIIT 2001-2005 B.Tech alumni list.\n\n' +
            'Name: ' + name + '\n' +
            'Branch: ' + branch + '\n' +
            'Page: ' + page + '\n\n' +
            need + '\n\n' +
            'Thanks,\n';
        link.href = 'mailto:' + address + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    });
})();

// Photo lightbox: a thumbnail opens larger over the page, and the page stays
// where it was. The thumbnail is a button, so a click never follows a link.
(function () {
    var buttons = Array.prototype.slice.call(document.querySelectorAll('[data-lightbox]'));
    if (!buttons.length) return;
    var box = null;
    var image = null;
    var closeButton = null;
    var opener = null;

    function build() {
        box = document.createElement('div');
        box.className = 'lightbox';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-label', 'Photo');
        box.hidden = true;
        box.innerHTML = '<button type="button" class="lightbox-close" aria-label="Close photo">\u00d7</button><img class="lightbox-img" alt="">';
        document.body.appendChild(box);
        image = box.querySelector('.lightbox-img');
        closeButton = box.querySelector('.lightbox-close');
        closeButton.addEventListener('click', close);
        box.addEventListener('click', function (event) {
            if (event.target === box) close();
        });
    }

    // One control inside the dialog, so Tab and Shift+Tab both stay on it.
    function onKey(event) {
        if (event.key === 'Escape' || event.key === 'Esc') {
            event.preventDefault();
            close();
            return;
        }
        if (event.key === 'Tab') {
            event.preventDefault();
            closeButton.focus();
        }
    }

    function open(button) {
        var thumb = button.querySelector('img');
        if (!thumb || !thumb.complete || !thumb.naturalWidth) return;
        if (!box) build();
        image.src = thumb.currentSrc || thumb.src;
        image.alt = button.getAttribute('data-lightbox-alt') || '';
        opener = button;
        box.hidden = false;
        document.documentElement.classList.add('lightbox-open');
        closeButton.focus();
        document.addEventListener('keydown', onKey);
    }

    function close() {
        if (!box || box.hidden) return;
        box.hidden = true;
        image.removeAttribute('src');
        document.documentElement.classList.remove('lightbox-open');
        document.removeEventListener('keydown', onKey);
        if (opener && opener.focus) opener.focus();
    }

    buttons.forEach(function (button) {
        button.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            open(button);
        });
    });
})();
