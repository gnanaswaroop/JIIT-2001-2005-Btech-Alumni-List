// Shared between the list and the map, so both narrow to the same people.
var JIIT = { filter: { query: '', branch: '', stale: '', keys: null } };

// The list's filter as a query string, so a profile opened from the list can carry it
// and Back can land on the same filtered list.
JIIT.listQuery = function () {
    var parts = [];
    if (JIIT.filter.query) parts.push('q=' + encodeURIComponent(JIIT.filter.query));
    if (JIIT.filter.branch) parts.push('branch=' + encodeURIComponent(JIIT.filter.branch));
    if (JIIT.filter.stale) parts.push('stale=' + encodeURIComponent(JIIT.filter.stale));
    return parts.length ? '?' + parts.join('&') : '';
};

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

// Some touch browsers apply :active only as the tap is released. Show the
// same feedback while the finger is down; a scroll cancels it as usual.
(function () {
    var pressed = null;
    var pointer = null;
    var startX = 0;
    var startY = 0;
    function release() {
        if (pressed) pressed.classList.remove('is-touch-pressed');
        pressed = null;
        pointer = null;
    }
    document.addEventListener('pointerdown', function (event) {
        if (event.pointerType !== 'touch' || !event.isPrimary) return;
        release();
        var target = event.target.closest('a, button, summary, input, select, textarea, #list .row');
        if (!target || target.matches(':disabled, input, select, textarea')) return;
        pressed = target;
        pointer = event.pointerId;
        startX = event.clientX;
        startY = event.clientY;
        pressed.classList.add('is-touch-pressed');
    }, { capture: true, passive: true });
    // The map pans without cancelling the pointer, so a drag ends the press too.
    document.addEventListener('pointermove', function (event) {
        if (event.pointerId === pointer && Math.hypot(event.clientX - startX, event.clientY - startY) > 10) release();
    }, { capture: true, passive: true });
    ['pointerup', 'pointercancel'].forEach(function (type) {
        document.addEventListener(type, function (event) {
            if (event.pointerId === pointer) release();
        }, { capture: true, passive: true });
    });
    window.addEventListener('blur', release);
})();

(function () {
    var rows = Array.prototype.slice.call(document.querySelectorAll('#list .row'));
    var search = document.getElementById('search');
    var branchSelect = document.getElementById('branch-filter');
    var staleSelect = document.getElementById('stale-filter');
    var foot = document.getElementById('list-foot');
    var pageStatus = document.getElementById('page-status');
    var more = document.getElementById('show-more');
    var PAGE = 25;
    var limit = PAGE;
    var shown = document.getElementById('shown');
    var empty = document.getElementById('empty');
    var query = '';
    var branch = '';
    var stale = '';

    // Rows past the page limit stay in the DOM, so the map and search still
    // see everyone; they are only held back from view.
    function apply(keepPage) {
        if (!keepPage) limit = PAGE;
        var count = 0;
        var onPage = 0;
        JIIT.filter.query = query;
        JIIT.filter.branch = branch;
        JIIT.filter.stale = stale;
        rows.forEach(function (row) {
            var match = JIIT.matches(row.getAttribute('data-search'), row.getAttribute('data-branch') || '', row.getAttribute('data-key') || '', row.getAttribute('data-stale') || '');
            if (match) count++;
            var paged = match && count > limit;
            row.hidden = !match;
            row.classList.toggle('is-paged', paged);
            if (match && !paged) onPage++;
        });
        if (shown) shown.textContent = count === rows.length ? String(rows.length) : count + ' of ' + rows.length;
        if (empty) empty.hidden = count > 0;
        if (foot) foot.hidden = onPage >= count;
        if (pageStatus) pageStatus.textContent = 'Showing ' + onPage + ' of ' + count + ' profiles';
        updateFilterUI();
        if (!keepPage) document.dispatchEvent(new Event('listfilter'));
    }

    // What the reader has narrowed to, shown under the filters so it can be seen
    // and undone: the place a map card was about, and one action that clears
    // everything at once.
    var chip = document.getElementById('place-chip');
    var chipLabel = document.getElementById('place-chip-label');
    var clearBtn = document.getElementById('clear-filters');

    function updateFilterUI() {
        if (clearBtn) clearBtn.hidden = !(query || branch || stale || JIIT.filter.keys);
        if (chip) {
            var show = !!(JIIT.filter.keys && JIIT.placeName !== null);
            // Counted from the rows on show, so a search or a branch filter
            // after the click never leaves the chip contradicting the list.
            if (show) {
                var n = rows.filter(function (row) { return !row.hidden; }).length;
                chipLabel.textContent = (JIIT.placeName ? JIIT.placeName + ' \u00b7 ' : '') + n + (n === 1 ? ' person' : ' people');
            }
            chip.hidden = !show;
        }
        // A letter with nobody behind it cannot be a jump, so it says so.
        Array.prototype.forEach.call(document.querySelectorAll('.az-key'), function (key) {
            var letter = key.getAttribute('data-letter');
            var has = rows.some(function (row) {
                if (row.hidden) return false;
                var names = (row.getAttribute('data-name') || '').toUpperCase().split('|')
                    .concat((row.getAttribute('data-aka') || '').toUpperCase().split('|'));
                return names.some(function (n) { return n.indexOf(letter) === 0; });
            });
            key.classList.toggle('is-empty', !has);
            key.disabled = !has;
        });
    }

    JIIT.updateFilterUI = updateFilterUI;
    JIIT.placeName = null;

    if (clearBtn) {
        clearBtn.addEventListener('click', function () {
            query = '';
            branch = '';
            stale = '';
            if (search) search.value = '';
            if (branchSelect) branchSelect.value = '';
            if (staleSelect) staleSelect.value = '';
            if (JIIT.clearPlace) JIIT.clearPlace();
            JIIT.filter.keys = null;
            apply();
        });
    }

    if (chip) {
        chip.addEventListener('click', function () {
            if (JIIT.clearPlace) JIIT.clearPlace();
            JIIT.filter.keys = null;
            JIIT.placeName = null;
            apply();
        });
    }

    JIIT.apply = apply;
    JIIT.showAll = function () {
        limit = rows.length;
        apply(true);
    };

    if (more) {
        more.addEventListener('click', function () {
            limit += PAGE;
            apply(true);
        });
    }

    if (search) {
        search.addEventListener('input', function (event) {
            query = event.target.value.trim().toLowerCase();
            apply();
        });
    }

    if (branchSelect) {
        branchSelect.addEventListener('change', function () {
            branch = branchSelect.value;
            apply();
        });
    }

    if (staleSelect) {
        staleSelect.addEventListener('change', function () {
            stale = staleSelect.value;
            apply();
        });
    }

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
            if (branchSelect) branchSelect.value = branch;
        }
        if (wantedStale) {
            stale = wantedStale;
            if (staleSelect) staleSelect.value = stale;
        }
        if (rows.length) apply();
    })();

    Array.prototype.forEach.call(document.querySelectorAll('.az-key'), function (key) {
        key.addEventListener('click', function () {
            var letter = key.getAttribute('data-letter');
            function startsWith(attribute) {
                return rows.filter(function (row) {
                    return !row.hidden && (row.getAttribute(attribute) || '').toUpperCase().split('|')
                        .some(function (n) { return n.indexOf(letter) === 0; });
                })[0];
            }
            // Current names first; an earlier name only when no current one starts with the letter.
            var target = startsWith('data-name') || startsWith('data-aka');
            if (!target) return;
            if (target.classList.contains('is-paged')) {
                var matching = rows.filter(function (row) { return !row.hidden; });
                limit = Math.ceil((matching.indexOf(target) + 1) / PAGE) * PAGE;
                apply(true);
            }
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });
})();

// The map: pins that share a spot pile into one numbered cluster, and clicking
// a cluster zooms in until the pins it stood for separate.
(function () {
    var frame = document.querySelector('[data-map]');
    var mapBlock = document.querySelector('.map-block');
    if (!frame) return;
    // The world map itself: the corner control holds its own small SVGs, so the
    // first svg in the frame is no longer the map.
    var svg = frame.querySelector('svg.map') || frame.querySelector('svg');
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

    // How many places a set of map dots covers to a reader: the locations
    // people name, so two spellings of one city count as two, the same way the
    // card counts them.
    function placeCount(list) {
        var n = 0;
        // Only the places named by people on show: a search can leave one of a
        // dot's two spellings with nobody behind it.
        (list || []).forEach(function (place) {
            var seen = [];
            visiblePeople(place).forEach(function (circle) {
                var label = circle.getAttribute('data-place') || '';
                if (seen.indexOf(label) === -1) seen.push(label);
            });
            n += seen.length;
        });
        return n;
    }

    var staticPins = svg.querySelector('.pins');
    if (staticPins) staticPins.style.display = 'none';

    var overlay = document.createElement('div');
    overlay.className = 'map-pins';
    frame.appendChild(overlay);

    var zoom = document.createElement('div');
    zoom.className = 'map-zoom';
    zoom.innerHTML = '<button type="button"><span aria-hidden="true">+</span><span class="visually-hidden">Zoom in</span></button>' +
        '<button type="button"><span aria-hidden="true">&minus;</span><span class="visually-hidden">Zoom out</span></button>' +
        '<button type="button"><span aria-hidden="true">Reset</span><span class="visually-hidden">Reset to the whole world</span></button>';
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
        var cy = (minY + maxY) / 2;
        // On a wide screen the found list covers the right edge of the map.
        var panel = document.querySelector('[data-map-found]:not([hidden])');
        var share = panel && window.innerWidth >= 760 ? Math.max(0.5, 1 - (panel.offsetWidth + 16) / boxWidth()) : 1;
        w /= share;
        view = clamp({ w: w, x0: (minX + maxX) / 2 - w * share / 2, y0: cy - w / 4 });
        applyView();
    }

    var picked = null;
    var pickedName = '';
    var pickedPlaces = 0;
    var pickedList = null;
    var pickedPin = null;
    // A card the reader closed stays closed until they pick a place again.
    var dismissed = false;

    // The list rows are the single rendering of a person, so the card borrows
    // them instead of describing people a second time.
    var rowByKey = {};
    Array.prototype.forEach.call(document.querySelectorAll('#list .row'), function (row) {
        rowByKey[row.getAttribute('data-key') || ''] = row;
    });

    var card = document.createElement('div');
    card.className = 'map-card';
    card.hidden = true;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'People at this place');
    card.innerHTML = '<div class="map-card-head"><div><h3 class="map-card-title"></h3><p class="map-card-sub"></p></div>' +
        '<button type="button" class="map-card-close" aria-label="Close this card">\u00d7</button></div>' +
        '<ul class="map-card-rows"></ul>' +
        '<button type="button" class="map-card-all"></button>';
    frame.appendChild(card);
    var cardTitle = card.querySelector('.map-card-title');
    var cardSub = card.querySelector('.map-card-sub');
    var cardRows = card.querySelector('.map-card-rows');
    var cardAll = card.querySelector('.map-card-all');
    card.querySelector('.map-card-close').addEventListener('click', function () { dismissCard(); });

    // The card's link takes the reader to the list it already filtered, rather
    // than opening a second view of the same people.
    cardAll.addEventListener('click', function () {
        // The list is already filtered to these people; only the card steps out
        // of the way, and it steps out first so the page has settled when the
        // list is measured for the scroll.
        setFull(false, true);
        dismissed = true;
        card.hidden = true;
        JIIT.showAll();
        var list = document.getElementById('list');
        if (list) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    document.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape') return;
        // The search field takes the key first: Escape empties it, and the next
        // one steps out of the map.
        var foundPanel = document.querySelector('[data-map-found]');
        var inList = !!foundPanel && foundPanel.contains(document.activeElement);
        if (findQuery && (inList || document.activeElement === findInput)) {
            clearFind();
            if (inList) findInput.focus();
            return;
        }
        // A person card or an enlarged photo over the map takes the key itself.
        if (document.querySelector('.person-card:not([hidden]), .lightbox:not([hidden])')) return;
        // Escape steps out one layer at a time: the pin card first, then the place
        // it was about, then the full screen map.
        if (!card.hidden) { dismissCard(); return; }
        if (picked) { clearPick(); return; }
        if (fullOpen) setFull(false);
    });

    function cardRowFor(row) {
        var li = document.createElement('li');
        li.className = 'map-card-row';
        var who = document.createElement('div');
        who.className = 'map-card-who';
        var photo = row.querySelector('img.avatar');
        if (photo) {
            var img = photo.cloneNode(false);
            img.removeAttribute('loading');
            img.alt = '';
            who.appendChild(img);
        } else {
            var initials = document.createElement('span');
            initials.className = 'avatar avatar-initials';
            initials.setAttribute('aria-hidden', 'true');
            initials.textContent = (row.getAttribute('data-name') || '').charAt(0);
            who.appendChild(initials);
        }
        var name = document.createElement('span');
        name.className = 'map-card-name';
        var nameCell = row.querySelector('.name');
        name.innerHTML = nameCell ? nameCell.innerHTML : (row.getAttribute('data-name') || '');
        who.appendChild(name);
        var profile = row.querySelector('a.person-link');
        if (profile) {
            var link = profile.cloneNode(true);
            link.textContent = 'Profile';
            // Several rows in one card each carry a Profile link, so the name
            // says whose it is rather than leaving a list of links all called
            // Profile.
            link.setAttribute('aria-label', 'Profile of ' + (row.getAttribute('data-name') || ''));
            who.appendChild(link);
        }
        li.appendChild(who);
        var branch = row.querySelector('.branch');
        if (branch && branch.textContent.trim()) {
            var branchLine = document.createElement('p');
            branchLine.className = 'map-card-line';
            branchLine.innerHTML = branch.innerHTML;
            li.appendChild(branchLine);
        }
        // The role and the company keep their own lines, as they do on the row
        // and the profile. Joined by a dot on one line, the company was cut off
        // with an ellipsis on a phone, and the dot could end a line and read as a
        // full stop. The place is what the card is about, so the row's location
        // line would only repeat the title.
        Array.prototype.forEach.call(row.querySelectorAll('.row-career .detail'), function (part) {
            var text = part.textContent.trim();
            if (!text) return;
            var line = document.createElement('p');
            line.className = 'map-card-line muted map-card-career';
            line.textContent = text;
            li.appendChild(line);
        });
        return li;
    }

    // A phone has no room to float a card over the map, so there the card drops
    // into the page under the map and pushes the filters and the list down.
    function placeCard() {
        if (!mapBlock) return;
        // Full screen has the whole viewport to work with, so the card only
        // stops floating when the screen itself is narrow. On a phone held
        // upright it becomes a sheet at the foot of the screen, and the map
        // stays exactly where it was when the pin was tapped.
        var narrow = window.innerWidth < 640;
        var phone = fullOpen ? narrow : frame.clientWidth < 640;
        var sheet = fullOpen && narrow;
        card.classList.toggle('is-sheet', sheet);
        // A sheet at the foot of the screen makes the map move up out of its
        // way; with no card the map sits in the middle of the screen.
        if (mapBlock) mapBlock.classList.toggle('has-sheet', sheet && !card.hidden);
        if (sheet) {
            card.classList.remove('is-inflow');
            if (card.parentNode !== frame) frame.appendChild(card);
            return;
        }
        card.classList.toggle('is-inflow', phone);
        if (phone) {
            if (card.parentNode !== mapBlock) mapBlock.insertBefore(card, frame.nextSibling);
        } else if (card.parentNode !== frame) {
            frame.appendChild(card);
        }
    }

    function positionCard() {
        if (!pickedPin) return;
        if (card.classList.contains('is-sheet')) {
            card.style.left = '';
            card.style.top = '';
            return;
        }
        var width = frame.clientWidth;
        // A narrow frame puts the card in the flow, where the page places it.
        // Full screen keeps it floating even on a narrow frame, because there
        // is no page under it to place anything in.
        if (width < 640 && !fullOpen) {
            card.style.left = '';
            card.style.top = '';
            return;
        }
        var height = frame.clientHeight;
        var cardWidth = card.offsetWidth;
        var cardHeight = card.offsetHeight;
        // A rebuild can leave the stored button off the page; the card then
        // anchors on the middle of the map instead of the top left corner.
        var onPage = pickedPin.isConnected;
        var pinX = onPage ? pickedPin.offsetLeft : width / 2;
        var pinY = onPage ? pickedPin.offsetTop : height / 2;
        var left;
        var top;
        if (width < 640) {
            // Phone: the card sits over the map, centred on the pin, and may
            // run past the bottom edge rather than move the page.
            left = Math.min(Math.max(12, pinX - cardWidth / 2), width - cardWidth - 12);
            top = pinY + 24;
            if (top + cardHeight > height - 10) top = Math.max(10, pinY - cardHeight - 24);
        } else {
            left = pinX + 26;
            if (left + cardWidth > width - 12) left = pinX - cardWidth - 26;
            left = Math.max(12, left);
            top = Math.min(Math.max(12, pinY - cardHeight / 2), height - cardHeight - 12);
            if (height - cardHeight - 12 < 12) top = 12;
        }
        card.style.left = Math.round(left) + 'px';
        card.style.top = Math.round(top) + 'px';
    }

    // The card belongs to the full screen map, where the directory list is not
    // on screen. Inline the click already filters the list, so a second list of
    // the same people inside the map would only repeat it.
    function buildCard() {
        if (!fullOpen || dismissed || !picked || !picked.length) {
            card.hidden = true;
            return;
        }
        var people = [];
        picked.forEach(function (key) {
            var row = rowByKey[key];
            if (row && !row.hidden) people.push(row);
        });
        var total = people.length;
        // Counted again here, since a search can change who is on show while the card is open.
        var places = placeCount(pickedList) || pickedPlaces || 1;
        cardTitle.textContent = pickedName || (places + (places === 1 ? ' location' : ' locations'));
        cardSub.textContent = total + (total === 1 ? ' person' : ' people') + ' \u00b7 ' +
            places + (places === 1 ? ' location' : ' locations');
        cardRows.innerHTML = '';
        people.slice(0, 4).forEach(function (row) {
            cardRows.appendChild(cardRowFor(row));
        });
        cardAll.textContent = 'See all ' + total + ' in the list \u2193';
        card.hidden = false;
        placeCard();
        positionCard();
    }

    function pick(keys, list, pin, name, zoomed) {
        dismissed = false;
        picked = keys.slice();
        pickedName = name || (list ? nameForPlaces(list) : '');
        // Places are the locations people name, not the dots on the map: two
        // spellings of one city share a dot but are two places to a reader.
        pickedList = list || null;
        pickedPlaces = placeCount(list);
        pickedPin = pin || null;
        JIIT.filter.keys = picked;
        JIIT.placeName = pickedName;
        JIIT.fromMap = true;
        JIIT.apply();
        JIIT.fromMap = false;
        // The pins are rebuilt here so the one that was clicked takes its
        // picked state, and so pickedPin points at the button on the page.
        render();
        buildCard();
        // A click that also zoomed is a step down into the map: stay on it.
        if (!fullOpen && !zoomed) revealList();
    }

    // On a phone the list sits under the map, so a click that filters it can
    // land below the fold. Bring it into view when it is out of sight, and leave
    // the page alone when it is already there.
    function revealList() {
        var list = document.querySelector('.split-list');
        if (!list) return;
        var box = list.getBoundingClientRect();
        // In sight already, including a long list the reader is part-way down
        // beside a map that stays put.
        if (box.top < window.innerHeight - 120 && box.bottom > 120) return;
        var head = list.querySelector('.section-head') || list;
        head.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function clearPick() {
        if (!picked) return;
        picked = null;
        pickedName = '';
        pickedPlaces = 0;
        pickedList = null;
        pickedPin = null;
        JIIT.filter.keys = null;
        JIIT.placeName = null;
        JIIT.fromMap = true;
        JIIT.apply();
        JIIT.fromMap = false;
        render();
        card.hidden = true;
        placeCard();
    }

    JIIT.clearPlace = clearPick;

    // Closing a card keeps the place it was about: the list stays narrowed and the
    // chip under the filters says which place, so nothing is lost by reading on.
    function dismissCard() {
        if (card.hidden) return;
        dismissed = true;
        card.hidden = true;
        placeCard();
    }

    // Finding a person on the full screen map: the field lights the people who
    // match where they already sit and dims the rest. Nothing is moved into a
    // panel beside the map, and the pins the map already draws are the data.
    var findInput = document.querySelector('[data-map-find-input]');
    var findClear = document.querySelector('[data-map-find-clear]');
    var findStatus = document.querySelector('[data-map-find-status]');
    var foundWrap = document.querySelector('[data-map-found]');
    var foundHead = document.querySelector('[data-map-found-head]');
    var foundRows = document.querySelector('[data-map-found-rows]');
    var findQuery = '';
    var focusKey = '';
    var foundSignature = '';
    // Two spellings of one city find the same people, so a search for either
    // reads as that city rather than half of it.
    var CITY_ALIASES = [['bengaluru', 'bangalore'], ['gurugram', 'gurgaon'], ['bombay', 'mumbai'], ['madras', 'chennai'], ['calcutta', 'kolkata']];

    // Added to the text rather than rewritten in it, so a partly typed name
    // finds people under either spelling.
    function withAliases(text) {
        var out = text || '';
        CITY_ALIASES.forEach(function (pair) {
            if (out.indexOf(pair[0]) !== -1) out += ' ' + pair[1];
            else if (out.indexOf(pair[1]) !== -1) out += ' ' + pair[0];
        });
        return out;
    }

    function findTokens() {
        return findQuery.toLowerCase().split(/\s+/).filter(function (token) { return token; });
    }

    // Every word typed has to appear in the person's search text, which already
    // carries their name, role, company, location and branch. A city name is in
    // there as part of the location, so a city finds its people the same way a
    // name finds one person.
    function matchesFind(circle) {
        var tokens = findTokens();
        if (!tokens.length) return false;
        var text = withAliases(circle.getAttribute('data-search') || '');
        for (var i = 0; i < tokens.length; i++) {
            if (text.indexOf(tokens[i]) === -1) return false;
        }
        return true;
    }

    function findHits(place) {
        return visiblePeople(place).filter(matchesFind);
    }

    function updateFindStatus(people, placeTotal, placeName) {
        if (!findStatus) return;
        if (!findTokens().length) { findStatus.textContent = ''; return; }
        if (!people) { findStatus.textContent = 'No one matches'; return; }
        findStatus.textContent = people + (people === 1 ? ' person' : ' people') +
            (placeName ? ' in ' + placeName : (placeTotal > 1 ? ' in ' + placeTotal + ' places' : ''));
    }

    // The name a set of matches reads as. One place names itself; several
    // spellings of one city still read as that city, so a search for Bangalore
    // answers as Bangalore rather than as three places. The query has to be the
    // whole name of one of them, so a half typed word is never shown as a place.
    function findPlaceName(matches) {
        if (!matches.length) return '';
        if (matches.length === 1) return shortPlace(matches[0].labels.join(' / '));
        var query = findTokens().join(' ');
        var whole = ' ' + query + ' ';
        var exact = '';
        var everywhere = matches.every(function (place) {
            var names = place.labels.map(shortPlace);
            if (place.metro) names.push(place.metro);
            return names.some(function (name) {
                var lower = name.toLowerCase();
                if (lower === query) exact = exact || name;
                CITY_ALIASES.forEach(function (pair) {
                    if ((lower === pair[0] && query === pair[1]) || (lower === pair[1] && query === pair[0])) {
                        exact = exact || query.charAt(0).toUpperCase() + query.slice(1);
                    }
                });
                return (' ' + withAliases(lower) + ' ').indexOf(whole) !== -1;
            });
        });
        return everywhere ? exact : '';
    }

    // The people a search found, in the panel beside the map. A row takes the
    // map to that person's pin, so the list and the map are the same answer.
    function drawFoundList(rows, placeName) {
        if (!foundWrap || !foundRows) return;
        var signature = rows.map(function (person) { return person.key + '\n' + person.placeLabel; }).join('\n');
        if (rows.length && signature === foundSignature) {
            if (foundHead) foundHead.textContent = placeName || rows.length + (rows.length === 1 ? ' person' : ' people');
            return;
        }
        foundSignature = signature;
        while (foundRows.firstChild) foundRows.removeChild(foundRows.firstChild);
        if (!rows.length) {
            foundWrap.hidden = true;
            if (foundHead) foundHead.textContent = '';
            return;
        }
        if (foundHead) foundHead.textContent = placeName || rows.length + (rows.length === 1 ? ' person' : ' people');
        var shown = rows.slice(0, 40);
        shown.forEach(function (person) {
            var li = document.createElement('li');
            var button = document.createElement('button');
            button.type = 'button';
            var name = document.createElement('span');
            name.className = 'map-found-name';
            name.textContent = person.name;
            var place = document.createElement('span');
            place.className = 'map-found-place';
            place.textContent = person.placeLabel;
            button.appendChild(name);
            button.appendChild(place);
            button.addEventListener('click', function () {
                focusKey = person.key;
                fitPlaces([person.place]);
            });
            li.appendChild(button);
            foundRows.appendChild(li);
        });
        if (rows.length > shown.length) {
            var more = document.createElement('li');
            more.className = 'map-found-more';
            more.textContent = 'and ' + (rows.length - shown.length) + ' more';
            foundRows.appendChild(more);
        }
        foundWrap.hidden = false;
    }

    // A name is placed only where it does not collide with another name or with
    // a dot, so labels thin out rather than pile up as the map fills.
    function placeLabels(candidates, boxes) {
        candidates.forEach(function (item) {
            if (!item.text) return;
            var w = item.text.length * 6.2 + 10;
            var box = { x0: item.x - w / 2, x1: item.x + w / 2, y0: item.y + 12, y1: item.y + 28 };
            for (var i = 0; i < boxes.length; i++) {
                if (box.x0 < boxes[i].x1 && boxes[i].x0 < box.x1 && box.y0 < boxes[i].y1 && boxes[i].y0 < box.y1) return;
            }
            boxes.push(box);
            var label = document.createElement('span');
            label.className = 'map-pin-label';
            label.textContent = item.text;
            item.button.appendChild(label);
        });
    }

    function clearFind() {
        findQuery = '';
        focusKey = '';
        if (findInput) findInput.value = '';
        if (findClear) findClear.hidden = true;
        updateFindStatus(0, 0);
        drawFoundList([], '');
        render();
    }

    function render() {
        var width = boxWidth();
        var height = width / 2;
        var scale = width / view.w;
        var clusters = [];
        var hits = [];
        // Names come in once the map is deep enough for pins to have separated;
        // at world zoom they would sit on top of one another.
        var labelOn = view.w <= 120;
        var labels = [];
        var boxes = [];
        // A search with no matches leaves the map alone: dimming every pin would
        // read as the map having broken rather than as the word not matching.
        var finding = false;
        var found = { people: 0, places: [] };
        var rows = [];
        if (findTokens().length) {
            places.forEach(function (place) {
                var matched = findHits(place);
                if (!matched.length) return;
                found.people += matched.length;
                found.places.push(place);
                matched.forEach(function (circle) {
                    var key = circle.getAttribute('data-key') || '';
                    rows.push({ key: key, name: key.split('|')[0], place: place, placeLabel: place.labels.join(' / ') });
                });
            });
            rows.sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
            finding = found.people > 0;
        }
        places.forEach(function (place) {
            if (!visiblePeople(place).length) return;
            var sx = (place.x - view.x0) * scale;
            var sy = (place.y - view.y0) * scale;
            if (sx < -30 || sy < -30 || sx > width + 30 || sy > height + 30) return;
            // A place with a match is drawn on its own and on top, so a search
            // can never leave the person it found hidden inside a cluster.
            if (finding && findHits(place).length) {
                hits.push({ x: sx, y: sy, place: place });
                return;
            }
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
            // A pin counts people, the same as the card and the list: a city ten
            // alumni name the same way reads 10, not 1. The card's subtitle still
            // says how many location strings those people used.
            var spot = cluster.places[0];
            var single = cluster.places.length === 1 && visiblePeople(spot).length === 1;
            var named = nameForPlaces(cluster.places);
            var otherPeople = 0;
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
                    otherPeople = total - bestPeople;
                }
            }
            var label = (named
                ? named + (otherPeople ? ' and ' + otherPeople + (otherPeople === 1 ? ' other' : ' others') + ', ' : ', ')
                : '') + total + (total === 1 ? ' person' : ' people');
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'map-pin' + (single ? (spot.region ? ' region' : '') : ' cluster');
            if (finding) button.classList.add('is-dim');
            button.style.left = (cluster.x / width) * 100 + '%';
            button.style.top = (cluster.y / height) * 100 + '%';
            button.setAttribute('aria-label', label);
            button.title = label;
            button.innerHTML = single
                ? '<span class="map-pin-dot"></span>'
                : '<span class="map-pin-count">' + total + '</span>';
            // A cluster named for a metro opens that metro, not the stray
            // places that happen to sit close to it on the map.
            var pickPlaces = cluster.places;
            var pickName = named;
            if (named && bestMetro && named === bestMetro) {
                var inMetro = cluster.places.filter(function (place) { return (place.metro || '') === bestMetro; });
                if (inMetro.length) pickPlaces = inMetro;
            }
            var pickKeys = keysOf({ places: pickPlaces });
            var isPicked = picked && picked.length === pickKeys.length &&
                pickKeys.every(function (key) { return picked.indexOf(key) !== -1; });
            if (isPicked) {
                button.classList.add('is-picked');
                pickedPin = button;
                // While its card is open the pin counts what the card shows, so
                // pin, card and list agree. Closed, it goes back to the whole
                // pixel cluster.
                var picked_people = pickKeys.length;
                if (picked_people !== total) {
                    var pickedLabel = (named ? named + ', ' : '') + picked_people + (picked_people === 1 ? ' person' : ' people');
                    var count = button.querySelector('.map-pin-count');
                    if (count) count.textContent = picked_people;
                    button.setAttribute('aria-label', pickedLabel);
                    button.title = pickedLabel;
                }
            }
            button.addEventListener('click', function () {
                if (isPicked) {
                    clearPick();
                    return;
                }
                if (single && view.w < W - 0.5) {
                    pick(pickKeys, pickPlaces, button, pickName);
                    return;
                }
                fitPlaces(cluster.places);
                pick(pickKeys, pickPlaces, button, pickName, true);
            });
            overlay.appendChild(button);
            // Every dot keeps its own room, so a name never covers a neighbour.
            boxes.push({ x0: cluster.x - 8, x1: cluster.x + 8, y0: cluster.y - 8, y1: cluster.y + 8 });
            if (labelOn && single) {
                var who = visiblePeople(spot)[0];
                if (who) labels.push({ x: cluster.x, y: cluster.y, text: (who.getAttribute('data-key') || '').split('|')[0], button: button });
            }
        });

        var placeName = findPlaceName(found.places);
        // Matches claim their label room first, ahead of the dimmed pins.
        if (finding) drawFindHits(hits, width, height, boxes, labelOn);
        placeLabels(labels, boxes);
        drawFoundList(rows, placeName);
        if (findTokens().length) updateFindStatus(found.people, found.places.length, placeName);
    }

    // The matched places, drawn above everything else. Places that share a point
    // would sit on top of one another, so a group of them is spread on a small
    // ring around that point: every match stays its own dot, clickable and
    // legible over the dimmed pins underneath.
    function drawFindHits(hits, width, height, boxes, labelOn) {
        var groups = [];
        hits.forEach(function (hit) {
            for (var i = 0; i < groups.length; i++) {
                if (Math.hypot(groups[i].x - hit.x, groups[i].y - hit.y) < 16) {
                    groups[i].items.push(hit);
                    return;
                }
            }
            groups.push({ x: hit.x, y: hit.y, items: [hit] });
        });
        var labels = [];
        groups.forEach(function (group) {
            var n = group.items.length;
            // A wider ring for a bigger group, so the dots do not cover each other.
            var radius = Math.max(16, n * 22 / (2 * Math.PI));
            group.items.forEach(function (hit, i) {
                var dx = 0;
                var dy = 0;
                if (n > 1) {
                    var angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
                    dx = Math.cos(angle) * radius;
                    dy = Math.sin(angle) * radius;
                }
                var matched = findHits(hit.place);
                // The circle's key is the person's name and the place they named.
                var names = matched.map(function (circle) { return (circle.getAttribute('data-key') || '').split('|')[0]; });
                var said = names.length > 3 ? names.slice(0, 3).join(', ') + ' and ' + (names.length - 3) + ' more' : names.join(', ');
                var label = said + ' \u00b7 ' + hit.place.labels.join(' / ');
                var button = document.createElement('button');
                button.type = 'button';
                button.className = 'map-pin is-hit' + (hit.place.region ? ' region' : '');
                button.style.left = ((hit.x + dx) / width) * 100 + '%';
                button.style.top = ((hit.y + dy) / height) * 100 + '%';
                button.setAttribute('aria-label', label);
                button.title = label;
                var dot = document.createElement('span');
                dot.className = 'map-pin-dot';
                dot.setAttribute('aria-hidden', 'true');
                button.appendChild(dot);
                // The card lists the people the dot is labelled with.
                var keys = matched.map(function (circle) { return circle.getAttribute('data-key'); });
                button.addEventListener('click', function () {
                    pick(keys, null, button, nameForPlaces([hit.place]));
                });
                // The redraw replaces the button the card is anchored to.
                if (picked && picked.length === keys.length && keys.every(function (key) { return picked.indexOf(key) !== -1; })) {
                    button.classList.add('is-picked');
                    pickedPin = button;
                }
                if (focusKey && keys.indexOf(focusKey) !== -1) button.classList.add('is-focus');
                boxes.push({ x0: hit.x + dx - 9, x1: hit.x + dx + 9, y0: hit.y + dy - 9, y1: hit.y + dy + 9 });
                if (labelOn) {
                    labels.push({ x: hit.x + dx, y: hit.y + dy, text: names[0] + (names.length > 1 ? ' +' + (names.length - 1) : ''), button: button });
                }
                overlay.appendChild(button);
            });
        });
        placeLabels(labels, boxes);
    }

    function applyView() {
        svg.setAttribute('viewBox', view.x0 + ' ' + view.y0 + ' ' + view.w + ' ' + (view.w / 2));
        // The land is a cached file behind the pins rather than part of this
        // svg, so it is given the same window the viewBox shows: the file is
        // scaled and offset to match, which keeps every dot on its country.
        svg.style.backgroundSize = (W / view.w * 100) + '% ' + (H / (view.w / 2) * 100) + '%';
        svg.style.backgroundPosition = (W > view.w ? view.x0 / (W - view.w) * 100 : 0) + '% ' +
            (H > view.w / 2 ? view.y0 / (H - view.w / 2) * 100 : 0) + '%';
        var atWorld = view.w >= W - 0.5;
        resetButton.disabled = atWorld;
        zoomOutButton.disabled = atWorld;
        render();
    }

    // Full screen: the same map filling the viewport, with the page behind it
    // held still. The block around the frame goes full screen, so the legend
    // and the panel come with it and the zoom controls stay where they were.
    var fullButton = document.querySelector('[data-map-full]');
    var fullOpen = false;
    var fullReturn = null;
    var fullScroll = 0;

    // The page behind stays out of the way for the keyboard too: the tab order
    // runs through the map only while it is open.
    var inerted = [];
    function setBackgroundInert(on) {
        if (!mapBlock) return;
        if (on) {
            for (var node = mapBlock; node && node.parentNode && node !== document.body; node = node.parentNode) {
                (function (current) {
                    Array.prototype.forEach.call(current.parentNode.children, function (sibling) {
                        if (sibling === current || sibling.hasAttribute('inert')) return;
                        // The person card and the enlarged photo open on top of the
                        // map, so they are not part of the page behind it.
                        if (sibling.matches('.person-card, .lightbox')) return;
                        sibling.setAttribute('inert', '');
                        inerted.push(sibling);
                    });
                })(node);
            }
        } else {
            inerted.forEach(function (element) { element.removeAttribute('inert'); });
            inerted = [];
        }
    }

    function blockWheel(event) {
        // The card scrolls its own rows; everything else on the held map is blocked.
        if (event.target.closest && event.target.closest('.map-card, .map-found')) return;
        event.preventDefault();
    }

    function setFull(on, keepPlace) {
        if (!fullButton || !mapBlock || fullOpen === on) return;
        // Read the page's position before the map leaves the flow: the page
        // shrinks behind it and the browser can clamp the offset under us.
        if (on) fullScroll = window.scrollY || window.pageYOffset || 0;
        fullOpen = on;
        if (!on) focusKey = '';
        // The field is only on screen in full view, so the map behind never
        // stays dimmed by a search nobody can see.
        if (!on && findQuery) {
            findQuery = '';
            if (findInput) findInput.value = '';
            if (findClear) findClear.hidden = true;
            if (findStatus) findStatus.textContent = '';
        }
        mapBlock.classList.toggle('is-full', on);
        document.documentElement.classList.toggle('map-full-open', on);
        document.body.classList.toggle('map-full-open', on);
        // The page behind is held still: nothing here scrolls, so a wheel over
        // the panel cannot bank a scroll that lands after the map closes.
        if (on) mapBlock.addEventListener('wheel', blockWheel, { passive: false });
        else mapBlock.removeEventListener('wheel', blockWheel, { passive: false });
        setBackgroundInert(on);
        fullButton.setAttribute('aria-expanded', on ? 'true' : 'false');
        var label = on ? 'Close full screen map' : 'Open the map full screen';
        fullButton.setAttribute('aria-label', label);
        fullButton.title = label;
        // The frame is a different size now, so the pins and any open card are
        // drawn again against it.
        applyView();
        if (picked) {
            if (on) buildCard();
            else card.hidden = true;
        }
        placeCard();
        if (picked && on) positionCard();
        if (on) {
            fullReturn = document.activeElement;
            fullButton.focus();
        } else {
            if (fullReturn && fullReturn.focus && fullReturn !== document.body) fullReturn.focus();
            // The list behind can change height while the map is open (a pin
            // filters it), so the page goes back where it was rather than
            // wherever the last reflow left it.
            if (!keepPlace) {
                window.scrollTo(0, fullScroll);
                requestAnimationFrame(function () { window.scrollTo(0, fullScroll); });
            }
        }
    }

    if (fullButton) {
        fullButton.addEventListener('click', function () { setFull(!fullOpen); });
    }

    if (findInput) {
        findInput.addEventListener('input', function () {
            findQuery = findInput.value.trim();
            focusKey = '';
            // An open pin card belongs to the pins this search is about to redraw.
            clearPick();
            if (findClear) findClear.hidden = !findQuery;
            render();
        });
        // Enter takes the map to the matches, so a single person found by name
        // is brought into view without hunting for the dot.
        findInput.addEventListener('keydown', function (event) {
            // Enter that only confirms composed text is not a request to search.
            if (event.key !== 'Enter' || event.isComposing) return;
            event.preventDefault();
            var matched = [];
            places.forEach(function (place) {
                if (visiblePeople(place).length && findHits(place).length) matched.push(place);
            });
            if (matched.length) fitPlaces(matched);
        });
    }
    if (findClear) {
        findClear.addEventListener('click', function () {
            clearFind();
            if (findInput) findInput.focus();
        });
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
        // Links and buttons inside the frame (the pin card's Profile link, for
        // one) must keep their own click. Capturing the pointer here would send
        // the click to the frame instead of the link.
        if (event.target.closest('button, a, input, label, .map-find, .map-found')) {
            drag = null;
            return;
        }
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
        // The card's own rows scroll; a wheel there is not a zoom.
        if (event.target.closest && event.target.closest('.map-card, .map-found')) return;
        event.preventDefault();
        var rect = frame.getBoundingClientRect();
        if (event.deltaY > 0) clearPick();
        zoomAt(event.deltaY < 0 ? 1.25 : 0.8, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    }, { passive: false });
    frame.addEventListener('dblclick', function (event) {
        // Double-clicking a word in the search field selects it.
        if (event.target.closest && event.target.closest('.map-find, .map-card, .map-found')) return;
        var rect = frame.getBoundingClientRect();
        zoomAt(2, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    });
    window.addEventListener('resize', function () {
        render();
        placeCard();
        if (picked) positionCard();
    });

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
        buildCard();
    });

    applyView();
})();


// Share button on a person card: the native share sheet where the browser has
// one, otherwise copy the link and say so. It takes the part of the page to
// wire up, so the same code serves a card opened over the list.
function initShare(root) {
    var buttons = Array.prototype.slice.call(root.querySelectorAll('[data-share]'));
    buttons.forEach(function (button) {
        if (button.dataset.shareReady) return;
        button.dataset.shareReady = '1';
        button.addEventListener('click', function () {
            var url = button.getAttribute('data-share-url') || location.href;
            var data = {
                title: button.getAttribute('data-share-title') || document.title,
                text: button.getAttribute('data-share-text') || '',
                url: url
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
                navigator.clipboard.writeText(url).then(done, function () {});
            } else {
                window.prompt('Copy this link', url);
            }
        });
    });
}
initShare(document);

// A profile has to be a linkedin.com/in address; anything else is refused rather
// than sent as a link that cannot be used. Links copied from LinkedIn carry
// tracking parameters, so only the address is kept.
var PROFILE = /^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/(?:[A-Za-z0-9\-_.]|%[0-9A-Fa-f]{2})+\/?$/i;

function tidyProfile(value) {
    var v = value.trim().replace(/\s+/g, '').replace(/[?#].*$/, '');
    if (!v) return '';
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    return v.replace(/^https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com/i, 'https://www.linkedin.com');
}

function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
}

// The Instinct mailbox that takes corrections. It is put together here from
// pieces, so the address is not written anywhere in the page.
function correctionAddress() {
    var parts = ['5saa8w', 'mail', 'instinct', 'com'];
    return parts[0] + '@' + parts.slice(1).join('.');
}

// A mail link only opens something when the machine has a mail app set up. When
// none answers, the page keeps its focus; the message is then put on the page,
// ready to copy, with the address it goes to written out beside it.
var mailHandedOff = false;
var sending = false;
window.addEventListener('blur', function () { mailHandedOff = true; });
document.addEventListener('visibilitychange', function () {
    if (document.hidden) mailHandedOff = true;
});

// Opening a mail link can fire beforeunload; that is not leaving the page.
function openMail(href) {
    sending = true;
    window.location.href = href;
    window.setTimeout(function () { sending = false; }, 1000);
}

function mailText(subject, body) {
    return 'To: ' + correctionAddress() + '\nSubject: ' + subject + '\n\n' + body;
}

function mailFallback(home) {
    var box = home.querySelector(':scope > .fix-fallback');
    if (box) return box;
    box = document.createElement('div');
    box.className = 'fix-fallback';
    box.hidden = true;
    var note = document.createElement('p');
    note.className = 'fix-fallback-note';
    var address = document.createElement('p');
    address.className = 'fix-fallback-address';
    address.textContent = correctionAddress();
    var text = document.createElement('textarea');
    text.className = 'fix-fallback-text';
    text.rows = 10;
    text.readOnly = true;
    text.setAttribute('aria-label', 'The message, ready to copy');
    var actions = document.createElement('div');
    actions.className = 'fix-fallback-actions';
    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'btn fix-copy';
    copy.textContent = 'Copy message';
    copy.addEventListener('click', function () {
        var failed = function () { text.focus(); text.select(); copy.textContent = 'Select it and copy'; };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text.value).then(function () { copy.textContent = 'Copied'; }, failed);
        } else {
            failed();
        }
    });
    actions.appendChild(copy);
    box.appendChild(note);
    box.appendChild(address);
    box.appendChild(text);
    box.appendChild(actions);
    // Right under the control that asked for it, not at the end of a long card.
    var anchor = home.querySelector(':scope > .fix-help');
    if (anchor) anchor.parentNode.insertBefore(box, anchor.nextSibling);
    else home.appendChild(box);
    return box;
}

function showMailFallback(subject, body, said, home) {
    var box = mailFallback(home);
    box.querySelector('.fix-fallback-note').textContent =
        'If your mail app did not open, copy the message and send it from your own mail to:';
    box.querySelector('.fix-fallback-text').value = mailText(subject, body);
    box.querySelector('.fix-copy').textContent = 'Copy message';
    box.hidden = false;
    if (said) said.textContent = 'If your mail app did not open: the message is below, ready to copy, and it goes to ' + correctionAddress() + '.';
    if (box.getBoundingClientRect().bottom > window.innerHeight) box.scrollIntoView({ block: 'nearest' });
    return box;
}

// The mail link is still tried first: where a mail app answers, it opens and the
// page loses its focus. If the page is still here a moment later, nothing took it.
var mailTimer = 0;

function tryMail(href, subject, body, said, home) {
    mailHandedOff = false;
    window.clearTimeout(mailTimer);
    openMail(href);
    mailTimer = window.setTimeout(function () {
        if (mailHandedOff || document.hidden) return;
        if (document.hasFocus && !document.hasFocus()) return;
        showMailFallback(subject, body, said, home);
    }, 1200);
}

// "Email a correction": opens a correction mail to Instinct with the row's details
// already filled in, so the sender only has to say what should change.
function initFixInfo(root) {
    var links = Array.prototype.slice.call(root.querySelectorAll('[data-fix-info]'));
    if (!links.length) return;
    var address = correctionAddress();
    var fields = [
        ['data-fix-role', 'Role'],
        ['data-fix-company', 'Company'],
        ['data-fix-location', 'Location'],
        ['data-fix-branch', 'Branch']
    ];
    links.forEach(function (link) {
        if (link.dataset.fixReady) return;
        link.dataset.fixReady = '1';
        var name = (link.getAttribute('data-fix-name') || '').trim();
        var page = link.getAttribute('data-fix-page') || location.href;
        var now = [];
        fields.forEach(function (field) {
            var value = (link.getAttribute(field[0]) || '').trim();
            if (value) now.push('  ' + field[1] + ': ' + value);
        });
        if (!now.length) now.push('  (nothing recorded yet)');
        // A row that already carries a profile link has nothing to gain from being
        // asked for one, so the ask is only in the draft when the row has none.
        var wantsProfile = !(link.getAttribute('data-fix-profile') || '').trim();
        var body = 'Correction for this row in the JIIT alumni directories.\n\n' +
            'Row: ' + name + '\n' +
            'Page: ' + page + '\n\n' +
            (wantsProfile ? 'LinkedIn profile link, if you have one: it is the most useful thing to send, it is enough on its own, and we can take your photo from it.\n\n' : '') +
            'Now on the page:\n' + now.join('\n') + '\n\n' +
            'Should say:\n' +
            '  Role:\n' +
            '  Company:\n' +
            '  Location:\n' +
            '  Anything else:\n\n' +
            'Anything else is fine too: a company page, a screenshot, or a sentence in your own words. There is no format to follow.\n\n' +
            'Send as many corrections as you like in one message, and you can come back to this page any time for more.';
        var subject = 'Correction for ' + name;
        link.href = 'mailto:' + address + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);

        // The message is reachable even when no mail app takes the link: a line
        // that says so, a control that asks for the copy, and the fallback itself.
        var actions = link.parentNode;
        var home = actions.parentNode;
        var said = home.querySelector('.fix-status');
        if (!said) {
            said = document.createElement('p');
            said.className = 'fix-status';
            said.setAttribute('aria-live', 'polite');
            home.insertBefore(said, actions.nextSibling);
        }
        var help = home.querySelector('.fix-help');
        if (!help) {
            help = document.createElement('button');
            help.type = 'button';
            help.className = 'fix-help';
            help.textContent = "Didn't open your mail app?";
            // Nothing about a failed mail app belongs on a page nobody has asked to
            // correct yet: the line and the control appear once the link is clicked.
            help.hidden = true;
            said.hidden = true;
            home.insertBefore(help, said.nextSibling);
        }
        help.addEventListener('click', function () {
            showMailFallback(subject, body, said, home);
        });
        link.addEventListener('click', function (event) {
            // tryMail opens the link itself; following it too would ask for two drafts.
            event.preventDefault();
            said.hidden = false;
            help.hidden = false;
            tryMail(link.getAttribute('href'), subject, body, said, home);
        });
    });
}
initFixInfo(document);

// The directory's Edit link lands on a person's page with ?edit=1. The fields
// open there, on the record they change, and the message is composed and sent
// from that page: nothing is edited inside the list any more.
function initPersonEdit() {
    var section = document.getElementById('person-edit');
    if (!section) return;
    if (new URLSearchParams(window.location.search).get('edit') !== '1') return;

    var name = section.getAttribute('data-name') || '';
    var batch = section.getAttribute('data-batch') || '';
    var back = section.getAttribute('data-back') || '/';
    var branches = (section.getAttribute('data-branches') || '').split('|').filter(Boolean);
    var labels = {};
    (section.getAttribute('data-branch-labels') || '').split('|').forEach(function (pair) {
        var cut = pair.indexOf('=');
        if (cut > 0) labels[pair.slice(0, cut)] = pair.slice(cut + 1);
    });

    var form = element('form', 'edit-form');
    form.noValidate = true;
    var fields = element('div', 'edit-fields');

    function control(label, key, value, node) {
        var wrap = element('div', 'edit-field');
        var tag = element('label', '', label);
        node.id = 'person-edit-' + key;
        tag.htmlFor = node.id;
        node.setAttribute('data-key', key);
        node.setAttribute('data-was', value);
        node.value = value;
        wrap.appendChild(tag);
        wrap.appendChild(node);
        return wrap;
    }
    function text(placeholder) {
        var input = element('input', 'search');
        input.type = 'text';
        input.autocomplete = 'off';
        input.maxLength = 200;
        if (placeholder) input.placeholder = placeholder;
        return input;
    }
    var pick = element('select', 'select');
    [''].concat(branches).forEach(function (value) {
        var option = element('option', '', value ? (labels[value] || value) : 'Not recorded');
        option.value = value;
        pick.appendChild(option);
    });

    // The profile link leads: it is the one thing that makes a row verifiable, and
    // the photo can come from it, so it is asked for first rather than last.
    fields.appendChild(control('LinkedIn profile', 'Profile', section.getAttribute('data-profile') || '', text('linkedin.com/in/…')));
    fields.appendChild(control('Role', 'Role', section.getAttribute('data-role') || '', text()));
    fields.appendChild(control('Company', 'Company', section.getAttribute('data-company') || '', text()));
    fields.appendChild(control('Location', 'Location', section.getAttribute('data-location') || '', text()));
    fields.appendChild(control('Branch', 'Branch', section.getAttribute('data-branch') || '', pick));
    // The ask belongs here, and only on a row that has no profile link yet: a row
    // that already carries one is not asked for it again.
    if (!(section.getAttribute('data-profile') || '').trim()) {
        var lead = element('p', 'edit-lead', 'Start with your LinkedIn profile link: it is the most useful thing to send, it is enough on its own, and we can take your photo from it.');
        form.appendChild(lead);
    }
    form.appendChild(fields);

    var note = element('textarea', 'review-note');
    note.maxLength = 500;
    form.appendChild(control('Anything else?', 'Note', '', note));

    var actions = element('div', 'edit-actions');
    var send = element('button', 'btn', 'Open email');
    send.type = 'submit';
    var close = element('button', 'btn btn-ghost', 'Close');
    close.type = 'button';
    actions.appendChild(send);
    actions.appendChild(close);
    form.appendChild(actions);

    var hint = 'Open email writes your change into your own mail app, addressed to the list\u2019s maintainer. Nothing is saved on this site.';
    var said = element('p', 'edit-status', hint);
    said.setAttribute('aria-live', 'polite');
    form.appendChild(said);
    var help = element('button', 'fix-help', "Didn't open your mail app?");
    help.type = 'button';
    help.hidden = true;
    form.appendChild(help);

    function changes() {
        var lines = [];
        Array.prototype.forEach.call(form.querySelectorAll('[data-key]'), function (input) {
            var key = input.getAttribute('data-key');
            var value = input.value.trim();
            if (value === input.getAttribute('data-was')) return;
            if (key === 'Note') { lines.push('  Should say: ' + value); return; }
            if (key === 'Profile' && value) value = tidyProfile(value);
            lines.push('  ' + key + ': ' + (value || (key === 'Branch' ? '(not recorded)' : '(remove)')));
        });
        return lines;
    }
    function message() {
        var now = [section.getAttribute('data-branch') || 'branch not recorded']
            .concat([section.getAttribute('data-role'), section.getAttribute('data-company'), section.getAttribute('data-location')].filter(Boolean))
            .join(' | ');
        return ['Correction for ' + batch, '', 'Needs a change:', '- ' + name + ' (' + now + ')'].concat(changes()).join('\n');
    }
    function badProfile() {
        var input = form.querySelector('[data-key="Profile"]');
        var value = input.value.trim();
        return value && value !== input.getAttribute('data-was') && !PROFILE.test(tidyProfile(value));
    }

    section.appendChild(form);
    // The write-freely line belongs under the form it is an alternative to, not
    // beside the form's own buttons.
    var orElse = section.querySelector('.edit-or');
    if (orElse) section.appendChild(orElse);
    section.hidden = false;
    var first = form.querySelector('input, select');
    if (first) first.focus();

    form.addEventListener('submit', function (event) {
        event.preventDefault();
        said.hidden = false;
        if (badProfile()) {
            said.textContent = 'A profile has to be a linkedin.com/in address. Fix it or clear it.';
            form.querySelector('[data-key="Profile"]').focus();
            return;
        }
        if (!changes().length) { said.textContent = 'Nothing has changed yet.'; return; }
        var subject = 'Correction: ' + name + ', ' + batch;
        var body = message();
        said.textContent = 'Opening your mail app. Send the email from there.';
        help.hidden = false;
        var head = 'mailto:' + correctionAddress() + '?subject=' + encodeURIComponent(subject) + '&body=';
        var link = head + encodeURIComponent(body);
        // Some mail apps cut off or refuse a long link: show the message to copy instead.
        if (link.length > 1900) {
            window.clearTimeout(mailTimer);
            showMailFallback(subject, body, said, form);
            said.textContent = 'This is too long to fill in for you. Copy the message below and paste it into the email that opens.';
            openMail(head + encodeURIComponent('(Paste the copied message here.)'));
            return;
        }
        tryMail(link, subject, body, said, form);
    });
    help.addEventListener('click', function () {
        said.hidden = false;
        if (badProfile()) { said.textContent = 'A profile has to be a linkedin.com/in address. Fix it or clear it.'; return; }
        if (!changes().length) { said.textContent = 'Nothing has changed yet.'; return; }
        showMailFallback('Correction: ' + name + ', ' + batch, message(), said, form);
    });
    form.addEventListener('input', function (event) {
        if (event.target.classList.contains('fix-fallback-text')) return;
        said.hidden = false;
        said.textContent = hint;
        window.clearTimeout(mailTimer);
        Array.prototype.forEach.call(form.querySelectorAll('.fix-fallback'), function (box) { box.remove(); });
    });
    close.addEventListener('click', function () {
        // Same site only: "notjiitalumni.com" contains the host as a substring.
        var from = null;
        try { from = document.referrer ? new URL(document.referrer).host : null; } catch (e) { from = null; }
        if (window.history.length > 1 && from === location.host) window.history.back();
        else window.location.href = back;
    });

    // A correction half typed here is as easy to lose as one half typed in the
    // list, so the same warning covers it. Opening a mail link is not leaving.
    window.addEventListener('beforeunload', function (event) {
        if (sending || !changes().length) return;
        event.preventDefault();
        event.returnValue = '';
    });
}
initPersonEdit();

// Photo lightbox: a thumbnail opens larger over the page, and the page stays
// where it was. The thumbnail is a button, so a click never follows a link.
var lightbox = { box: null, image: null, closeButton: null, opener: null };

function initLightbox(root) {
    var buttons = Array.prototype.slice.call(root.querySelectorAll('[data-lightbox]'));
    buttons.forEach(function (button) {
        if (button.dataset.lightboxReady) return;
        button.dataset.lightboxReady = '1';
        button.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            openLightbox(button);
        });
    });
}

function buildLightbox() {
    lightbox.box = document.createElement('div');
    lightbox.box.className = 'lightbox';
    lightbox.box.setAttribute('role', 'dialog');
    lightbox.box.setAttribute('aria-modal', 'true');
    lightbox.box.setAttribute('aria-label', 'Photo');
    lightbox.box.hidden = true;
    lightbox.box.innerHTML = '<button type="button" class="lightbox-close" aria-label="Close photo">\u00d7</button><img class="lightbox-img" alt="">';
    document.body.appendChild(lightbox.box);
    lightbox.image = lightbox.box.querySelector('.lightbox-img');
    lightbox.closeButton = lightbox.box.querySelector('.lightbox-close');
    lightbox.closeButton.addEventListener('click', closeLightbox);
    lightbox.box.addEventListener('click', function (event) {
        if (event.target === lightbox.box) closeLightbox();
    });
}

// One control inside the dialog, so Tab and Shift+Tab both stay on it.
function lightboxKey(event) {
    if (event.key === 'Escape' || event.key === 'Esc') {
        event.preventDefault();
        closeLightbox();
        return;
    }
    if (event.key === 'Tab') {
        event.preventDefault();
        lightbox.closeButton.focus();
    }
}

function openLightbox(button) {
    var thumb = button.querySelector('img');
    if (!thumb || !thumb.complete || !thumb.naturalWidth) return;
    if (!lightbox.box) buildLightbox();
    lightbox.image.src = button.getAttribute('data-full') || thumb.currentSrc || thumb.src;
    lightbox.image.alt = button.getAttribute('data-lightbox-alt') || '';
    lightbox.opener = button;
    lightbox.box.hidden = false;
    document.documentElement.classList.add('lightbox-open');
    lightbox.closeButton.focus();
    document.addEventListener('keydown', lightboxKey);
}

function closeLightbox() {
    if (!lightbox.box || lightbox.box.hidden) return;
    lightbox.box.hidden = true;
    lightbox.image.removeAttribute('src');
    document.documentElement.classList.remove('lightbox-open');
    document.removeEventListener('keydown', lightboxKey);
    if (lightbox.opener && lightbox.opener.focus) lightbox.opener.focus();
}

initLightbox(document);

// The page-not-found list: every word typed must appear in a person's line, so
// "ravi cognizant" finds one person. Without JavaScript the full list still shows.
function initFind(root) {
    var input = root.querySelector('#find-person');
    if (!input) return;
    var items = Array.prototype.slice.call(root.querySelectorAll('.find-item'));
    var count = root.querySelector('#find-count');
    var empty = root.querySelector('#find-empty');
    function update() {
        var words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
        var shown = 0;
        items.forEach(function (item) {
            var text = item.getAttribute('data-find') || '';
            var match = words.every(function (word) { return text.indexOf(word) !== -1; });
            item.hidden = !match;
            if (match) shown++;
        });
        count.textContent = words.length ? 'Showing ' + shown + ' of ' + items.length : items.length + ' people';
        empty.hidden = shown !== 0;
    }
    input.addEventListener('input', update);
    update();
}
initFind(document);

// A person's card opens over the list instead of replacing it: the list keeps
// its filters, its letter jump and its scroll position, so closing returns to
// exactly the place you left. The person's own URL still works on its own for
// a shared link, a bookmark or a search result.
(function () {
    var modal = document.getElementById('person-card');
    if (!modal) return;
    var body = modal.querySelector('.person-card-body');
    var list = document.getElementById('list');
    var cache = {};
    var opener = null;
    var pushed = false;

    function fill(html, href) {
        body.innerHTML = html;
        // The card is the person's own article lifted onto the list page, so its
        // "?edit=1" would open the list's own URL and no form. Point it at them.
        var edit = body.querySelector('.editprofile');
        if (edit && href) edit.setAttribute('href', href.split('?')[0] + '?edit=1#person-edit');
        initShare(body);
        initFixInfo(body);
        initLightbox(body);
        JIIT.personNav(body);
        var close = body.querySelector('[data-card-close]');
        if (close && close.focus) close.focus();
    }

    function load(href) {
        modal.hidden = false;
        document.documentElement.classList.add('card-open');
        if (cache[href]) {
            fill(cache[href], href);
            return;
        }
        body.innerHTML = '<p class="card-loading">Loading…</p>';
        fetch(href, { credentials: 'same-origin' }).then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.text();
        }).then(function (text) {
            var doc = new DOMParser().parseFromString(text, 'text/html');
            var article = doc.querySelector('article.person');
            if (!article) throw new Error('no card');
            cache[href] = article.outerHTML;
            if (!modal.hidden) fill(cache[href], href);
        }).catch(function () {
            window.location.href = href;
        });
    }

    function openCard(href) {
        // A second press while the card is loading must not add another history entry.
        if (!modal.hidden) return;
        opener = document.activeElement;
        pushed = true;
        // The filter travels with the card, so Back returns to the same filtered list
        // and the card's Next knows which people the reader is looking at.
        var target = href + JIIT.listQuery();
        history.pushState({ card: target }, '', target);
        load(target);
    }

    function closeCard(fromHistory) {
        if (modal.hidden) return;
        modal.hidden = true;
        body.innerHTML = '';
        document.documentElement.classList.remove('card-open');
        if (!fromHistory && pushed) {
            pushed = false;
            if (opener && opener.focus) opener.focus({ preventScroll: true });
            history.back();
            return;
        }
        pushed = false;
        if (opener && opener.focus) opener.focus();
    }

    if (list) {
        list.addEventListener('click', function (event) {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
            var target = event.target;
            if (target.closest('button, [data-lightbox], .row-edit')) return;
            var link = target.closest('a');
            if (link && !link.getAttribute('href')) return;
            var href = link ? link.getAttribute('href') : '';
            if (href && href.indexOf('persons/') === -1) return;
            if (!href) {
                var row = target.closest('.row');
                if (!row) return;
                var personLink = row.querySelector('a.person-link');
                if (!personLink) return;
                href = personLink.getAttribute('href');
            }
            event.preventDefault();
            openCard(href);
        });
    }

    // The map's pop-up card has its own "Profile" link. It opens the same person
    // card as a row in the list, so the map and the list behave the same way.
    document.addEventListener('click', function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
        var link = event.target.closest ? event.target.closest('.map-card a[href]') : null;
        if (!link) return;
        var href = link.getAttribute('href') || '';
        if (href.indexOf('persons/') === -1) return;
        event.preventDefault();
        openCard(href);
    });

    modal.addEventListener('click', function (event) {
        if (event.target.closest('[data-card-close]')) {
            event.preventDefault();
            closeCard(false);
            return;
        }
        if (event.target === modal) closeCard(false);
    });

    document.addEventListener('keydown', function (event) {
        if (modal.hidden) return;
        // An enlarged photo over the card takes the key first.
        if (document.querySelector('.lightbox:not([hidden])')) return;
        if (event.key === 'Escape' || event.key === 'Esc') {
            event.preventDefault();
            closeCard(false);
        }
    });

    window.addEventListener('popstate', function () {
        if (!modal.hidden) closeCard(true);
    });
})();

// Corrections: a card that is not confirmed can be edited, in the directory and
// on the review page. Nothing is stored or posted; "Open email" opens the sender's own
// mail app with the changes, addressed to the Instinct mailbox.
(function () {
    var review = document.getElementById('review');
    var list = review || document.getElementById('list');
    if (!list) return;
    var rows = Array.prototype.slice.call(list.querySelectorAll('.row'));
    var batch = list.getAttribute('data-batch');
    var branches = (list.getAttribute('data-branches') || '').split('|').filter(Boolean);
    // The words a branch is called, when they differ from the group value it is stored as.
    var branchLabels = {};
    (list.getAttribute('data-branch-labels') || '').split('|').forEach(function (pair) {
        var cut = pair.indexOf('=');
        if (cut > 0) branchLabels[pair.slice(0, cut)] = pair.slice(cut + 1);
    });
    // Some mail apps cut or refuse a long mailto link, so past this the message
    // is copied for the sender to paste instead.
    var MAX_LINK = 1900;

    // What the filters left, said beside them. One place, so a row that a
    // refused save brings back into view is counted too.
    function reviewCount() {
        var el = document.getElementById('review-count');
        if (!el) return;
        var shown = 0;
        rows.forEach(function (row) { if (!row.hidden) shown++; });
        el.textContent = shown === rows.length ? 'Showing all ' + rows.length : 'Showing ' + shown + ' of ' + rows.length;
    }

    function dropCopies() {
        window.clearTimeout(mailTimer);
        Array.prototype.forEach.call(document.querySelectorAll('.by-hand, .fix-fallback'), function (box) { box.remove(); });
        var fallback = document.getElementById('review-fallback');
        if (fallback) fallback.hidden = true;
    }

    function build(row) {
        var box = row.querySelector('.row-edit');
        var id = row.id;
        var form = element('form', 'edit-form');
        form.noValidate = true;
        var fields = element('div', 'edit-fields');

        function field(label, key, value, control) {
            var wrap = element('div', 'edit-field');
            var name = element('label', '', label);
            name.htmlFor = id + '-' + key;
            control.id = id + '-' + key;
            control.setAttribute('data-key', key);
            control.setAttribute('data-was', value);
            control.value = value;
            wrap.appendChild(name);
            wrap.appendChild(control);
            return wrap;
        }
        function input(placeholder) {
            var control = element('input', 'search');
            control.type = 'text';
            control.autocomplete = 'off';
            control.maxLength = 200;
            if (placeholder) control.placeholder = placeholder;
            return control;
        }
        var pick = element('select', 'select');
        [''].concat(branches).forEach(function (name) {
            var option = element('option', '', name ? (branchLabels[name] || name) : 'Not recorded');
            option.value = name;
            pick.appendChild(option);
        });

        // Profile first, for the same reason as on the person page: it is the one
        // field that makes the row verifiable, and the photo can come from it.
        fields.appendChild(field('LinkedIn profile', 'Profile', box.getAttribute('data-profile'), input('linkedin.com/in/…')));
        fields.appendChild(field('Role', 'Role', box.getAttribute('data-role'), input()));
        fields.appendChild(field('Company', 'Company', box.getAttribute('data-company'), input()));
        fields.appendChild(field('Location', 'Location', box.getAttribute('data-location'), input()));
        fields.appendChild(field('Branch', 'Branch', row.getAttribute('data-branch') || '', pick));
        if (!(box.getAttribute('data-profile') || '').trim()) {
            var lead = element('p', 'edit-lead', 'Start with your LinkedIn profile link: it is the most useful thing to send, it is enough on its own, and we can take your photo from it.');
            form.appendChild(lead);
        }
        form.appendChild(fields);

        var note = element('textarea', 'review-note');
        note.maxLength = 500;
        form.appendChild(field('Anything else?', 'Note', '', note));

        var actions = element('div', 'edit-actions');
        var save = element('button', 'btn', 'Open email');
        save.type = 'submit';
        var cancel = element('button', 'btn btn-ghost', 'Close');
        cancel.type = 'button';
        actions.appendChild(save);
        actions.appendChild(cancel);
        form.appendChild(actions);
        var hint = 'Open email writes your change into your own mail app, addressed to the list\u2019s maintainer. Nothing is saved on this site.';
        var said = element('p', 'edit-status', hint);
        said.setAttribute('aria-live', 'polite');
        form.appendChild(said);
        var help = element('button', 'fix-help', "Didn't open your mail app?");
        help.type = 'button';
        form.appendChild(help);
        help.addEventListener('click', function () {
            if (refuseBadProfiles([row], said)) return;
            if (!changes(row).length) {
                said.textContent = 'Nothing has changed yet.';
                return;
            }
            showMailFallback('Correction: ' + row.getAttribute('data-name') + ', ' + batch, message([row], 'Correction for ' + batch), said, form);
        });

        form.addEventListener('submit', function (event) {
            event.preventDefault();
            if (refuseBadProfiles([row], said)) return;
            if (!changes(row).length) {
                said.textContent = 'Nothing has changed yet.';
                return;
            }
            var name = row.getAttribute('data-name');
            send('Correction: ' + name + ', ' + batch, message([row], 'Correction for ' + batch), said, form);
        });
        cancel.addEventListener('click', function () {
            // Not form.reset(): a select would fall back to its first option, not the card's own.
            Array.prototype.forEach.call(form.querySelectorAll('[data-key]'), function (control) {
                control.value = control.getAttribute('data-was');
            });
            form.hidden = true;
            row.classList.remove('is-editing');
            said.textContent = hint;
            dropCopies();
            var open = box.querySelector('.edit-open');
            open.setAttribute('aria-expanded', 'false');
            open.focus();
            update();
        });
        form.addEventListener('input', function (event) {
            // An earlier warning no longer describes what is typed now.
            if (event.target.classList.contains('by-hand')) return;
            said.textContent = hint;
            dropCopies();
            update();
        });
        form.addEventListener('change', update);
        box.appendChild(form);
        return form;
    }

    // The lines for one card: only what differs from what it shows now.
    function changes(row) {
        var lines = [];
        Array.prototype.forEach.call(row.querySelectorAll('.edit-form [data-key]'), function (control) {
            var key = control.getAttribute('data-key');
            var value = control.value.trim();
            if (value === control.getAttribute('data-was')) return;
            if (key === 'Note') {
                lines.push('  Should say: ' + value);
                return;
            }
            if (key === 'Profile' && value) value = tidyProfile(value);
            lines.push('  ' + key + ': ' + (value || (key === 'Branch' ? '(not recorded)' : '(remove)')));
        });
        return lines;
    }

    function block(row) {
        var head = '- ' + row.getAttribute('data-name') + ' (' + row.querySelector('.row-edit').getAttribute('data-now') + ')';
        return [head].concat(changes(row)).join('\n');
    }

    function message(these, title) {
        return [title, '', 'Needs a change:', these.map(block).join('\n')].join('\n');
    }

    function changed() {
        return rows.filter(function (row) { return changes(row).length; });
    }

    // A bad profile address stops Save, Send and Copy, with the cards named.
    function refuseBadProfiles(these, said) {
        var bad = these.filter(function (row) {
            var control = row.querySelector('.edit-form [data-key="Profile"]');
            if (!control) return false;
            var value = control.value.trim();
            return value && value !== control.getAttribute('data-was') && !PROFILE.test(tidyProfile(value));
        });
        if (!bad.length) return false;
        said.textContent = 'A profile has to be a linkedin.com/in address: ' + bad.map(function (row) { return row.getAttribute('data-name'); }).join(', ') + '. Fix it or clear it.';
        bad[0].hidden = false;
        bad[0].querySelector('.edit-form').hidden = false;
        bad[0].classList.add('is-editing');
        reviewCount();
        bad[0].querySelector('.edit-open').setAttribute('aria-expanded', 'true');
        bad[0].querySelector('.edit-form [data-key="Profile"]').focus();
        return true;
    }

    function copyText(text, done, failed) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(done, failed);
        } else {
            failed();
        }
    }

    function full(subject, body) {
        return mailText(subject, body);
    }

    // The clipboard is refused in some in-app browsers: show the whole message
    // on the page, line breaks and all, ready to select.
    function byHand(text, said, home) {
        var box = home.querySelector('.by-hand');
        if (!box) {
            box = element('textarea', 'review-note by-hand');
            box.rows = 10;
            box.readOnly = true;
            box.setAttribute('aria-label', 'Copy this and email it');
            home.appendChild(box);
        }
        home.hidden = false;
        box.value = text;
        box.focus();
        box.select();
        said.textContent = 'Could not copy for you. The message is below, ready to select.';
    }

    function send(subject, body, said, home) {
        dropCopies();
        var head = 'mailto:' + correctionAddress() + '?subject=' + encodeURIComponent(subject) + '&body=';
        var link = head + encodeURIComponent(body);
        if (link.length <= MAX_LINK) {
            said.textContent = 'Opening your mail app. Send the email from there.';
            tryMail(link, subject, body, said, home);
            return;
        }
        copyText(body, function () {
            said.textContent = 'This is too long to fill in for you. The message is copied: paste it into the email that opens.';
            openMail(head + encodeURIComponent('(Paste the copied message here.)'));
        }, function () {
            byHand(full(subject, body), said, home);
            openMail(head + encodeURIComponent('(Paste the message from the page here.)'));
        });
    }

    // The review page also gathers every edited card into one message.
    var bar = review && document.getElementById('review-bar');
    var status = review && document.getElementById('review-status');
    function update() {
        if (!bar) return;
        var n = changed().length;
        bar.hidden = !n;
        status.textContent = n + (n === 1 ? ' card changed.' : ' cards changed.');
    }

    if (bar) {
        var allSubject = function (n) { return 'Bulk review: ' + n + (n === 1 ? ' row' : ' rows') + ', ' + batch; };
        var home = document.getElementById('review-fallback');
        var show = function (text) {
            home.hidden = false;
            var box = document.getElementById('review-text');
            box.value = text;
            box.focus();
            box.select();
            status.textContent = 'Could not copy for you. The message is below, ready to select.';
        };
        document.getElementById('review-send').addEventListener('click', function () {
            var these = changed();
            if (!these.length || refuseBadProfiles(these, status)) return;
            send(allSubject(these.length), message(these, 'Bulk review for ' + batch), status, document.getElementById('review-fallback'));
        });
        document.getElementById('review-copy').addEventListener('click', function () {
            var these = changed();
            if (!these.length || refuseBadProfiles(these, status)) return;
            var text = full(allSubject(these.length), message(these, 'Bulk review for ' + batch));
            copyText(text, function () { status.textContent = 'Message copied, with the address and subject.'; }, function () { show(text); });
        });
    }

    // Only the review page edits in place. In the directory the Edit control is a
    // link to the person's page, and the fields open there.
    if (review) list.addEventListener('click', function (event) {
        var open = event.target.closest('.edit-open');
        if (!open) return;
        var row = open.closest('.row');
        var form = row.querySelector('.edit-form');
        if (!form) form = build(row);
        else form.hidden = !form.hidden;
        open.setAttribute('aria-expanded', String(!form.hidden));
        row.classList.toggle('is-editing', !form.hidden);
        if (!form.hidden) form.querySelector('input').focus();
    });

    if (review) Array.prototype.forEach.call(list.querySelectorAll('.edit-open'), function (button) { button.hidden = false; });

    // The review page's own search and branch filter.
    if (review) {
        var search = document.getElementById('review-search');
        var branch = document.getElementById('review-branch');
        var narrow = function () {
            var query = search.value.trim().toLowerCase();
            var wanted = branch.value;
            rows.forEach(function (row) {
                var value = row.getAttribute('data-branch') || '';
                row.hidden = !((!query || row.getAttribute('data-search').indexOf(query) !== -1) &&
                    (!wanted || (wanted === '__none' ? value === '' : value === wanted)));
            });
            reviewCount();
        };
        search.addEventListener('input', narrow);
        branch.addEventListener('change', narrow);

        // Jump to a letter: scroll to the first card whose name starts with it.
        Array.prototype.forEach.call(document.querySelectorAll('.az-key'), function (key) {
            key.addEventListener('click', function () {
                var letter = key.getAttribute('data-letter');
                function first(attribute) {
                    return rows.filter(function (row) {
                        return !row.hidden && (row.getAttribute(attribute) || '').toUpperCase().split('|')
                            .some(function (name) { return name.indexOf(letter) === 0; });
                    })[0];
                }
                var target = first('data-name') || first('data-aka');
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        });
    }

    window.addEventListener('beforeunload', function (event) {
        if (sending || !changed().length) return;
        event.preventDefault();
        event.returnValue = '';
    });
})();

// On the review page a tap on the row body opens the person's page: the row has no
// person card there, so the row leads to the same page its name link and its View
// more link do. The name link stays the control that takes focus; the row adds no
// tab stop of its own, and a drag, a control, or a link to somewhere else is left
// to do its own thing.
(function () {
    var review = document.getElementById('review');
    if (!review) return;
    var DRAG = 12;
    var down = null;
    review.addEventListener('pointerdown', function (event) {
        down = event.button ? null : { x: event.clientX, y: event.clientY };
    });
    review.addEventListener('pointercancel', function () { down = null; });
    review.addEventListener('click', function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
        if (down && (Math.abs(event.clientX - down.x) > DRAG || Math.abs(event.clientY - down.y) > DRAG)) return;
        down = null;
        var target = event.target;
        // The pencil, an opened form and every other control keep their own click.
        if (target.closest('button, [data-lightbox], .row-edit')) return;
        var link = target.closest('a');
        if (link) return;
        var row = target.closest('.row');
        if (!row) return;
        var personLink = row.querySelector('a.person-link');
        if (!personLink) return;
        var href = personLink.getAttribute('href') || '';
        if (href.indexOf('persons/') === -1) return;
        window.location.assign(href);
    });
})();


// The theme is optional: it follows the system until the reader picks one, and the
// choice is remembered. The head applies it before the first paint.
(function () {
    var button = document.querySelector('[data-theme-toggle]');
    if (!button) return;
    var order = ['auto', 'light', 'dark'];
    var names = { auto: 'System', light: 'Light', dark: 'Dark' };
    var current = 'auto';
    try {
        var saved = localStorage.getItem('jiit-theme');
        if (saved && order.indexOf(saved) !== -1) current = saved;
    } catch (error) {}
    function show(choice) {
        if (choice === 'auto') document.documentElement.removeAttribute('data-theme');
        else document.documentElement.setAttribute('data-theme', choice);
        var value = button.querySelector('[data-theme-value]');
        if (value) value.textContent = names[choice];
        else button.textContent = 'Theme: ' + names[choice];
        button.setAttribute('aria-label', 'Colour theme: ' + names[choice] + '. Click to change.');
        try { localStorage.setItem('jiit-theme', choice); } catch (error) {}
    }
    show(current);
    button.hidden = false;
    button.addEventListener('click', function () {
        current = order[(order.indexOf(current) + 1) % order.length];
        show(current);
    });
})();


// The header menu is a details element, so it opens and closes without this. The
// script only adds what a details element does not do by itself: Escape closes it
// and hands focus back to the control, a click outside closes it, and the control
// carries the expanded state for anything that does not read details natively.
(function () {
    var menu = document.querySelector('.site-menu');
    if (!menu) return;
    var toggle = menu.querySelector('summary');
    if (!toggle) return;
    function sync() { toggle.setAttribute('aria-expanded', menu.open ? 'true' : 'false'); }
    menu.addEventListener('toggle', sync);
    // The toggle event lands a tick after the default action, so the state is
    // also written straight after a click, which is when a reader needs it.
    toggle.addEventListener('click', function () { setTimeout(sync, 0); });
    sync();
    function close() { menu.open = false; sync(); }
    // Heard on the way down, so one Escape closes the menu and does not also
    // undo something on the map behind it.
    document.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape' || !menu.open) return;
        event.stopPropagation();
        close();
        toggle.focus();
    }, true);
    // pointerdown, because iOS Safari sends no click to the document for a tap
    // on plain page text.
    document.addEventListener('pointerdown', function (event) {
        if (menu.open && !menu.contains(event.target)) close();
    });
    menu.addEventListener('focusout', function (event) {
        if (menu.open && event.relatedTarget && !menu.contains(event.relatedTarget)) close();
    });
})();

// Back and Next on a profile: Back returns to the list at the row he left, Next moves
// to the next profile in the order the list shows. The markup is a pair of real links,
// so this only carries the filter and corrects the order; it runs on the page and again
// each time a profile is opened as a card over the list.
JIIT.personNav = function (root) {
    var nav = (root || document).querySelector('[data-person-nav]');
    if (!nav || nav.getAttribute('data-nav-ready')) return;
    nav.setAttribute('data-nav-ready', '1');
    var search = window.location.search || '';
    var back = nav.querySelector('[data-nav-back]');
    if (back && search) {
        // The row anchor has to stay last: a query after the # is part of the fragment.
        var parts = back.getAttribute('href').split('#');
        back.setAttribute('href', parts[0] + search + (parts[1] ? '#' + parts[1] : ''));
    }
    var params = new URLSearchParams(search);
    var query = (params.get('q') || '').trim().toLowerCase();
    var branch = params.get('branch') || '';
    var stale = params.get('stale') || '';
    if (!query && !branch && !stale) return; // unfiltered: the order the page was built with is the list's order
    var here = window.location.pathname;
    fetch('/data/people-order.json').then(function (response) {
        return response.ok ? response.json() : null;
    }).then(function (list) {
        if (!list) return;
        var visible = list.filter(function (person) {
            var matchesQuery = !query || (person.s || '').indexOf(query) !== -1;
            var matchesBranch = !branch || (branch === '__none' ? (person.b || '') === '' : person.b === branch);
            var matchesStale = !stale || (person.st || '') === stale;
            return matchesQuery && matchesBranch && matchesStale;
        });
        var index = -1;
        for (var i = 0; i < visible.length; i++) { if (visible[i].u === here) { index = i; break; } }
        if (index === -1) return; // not in the filtered set: leave the built link alone rather than guess
        var link = nav.querySelector('a[data-nav-next]');
        if (index + 1 < visible.length) {
            if (link) link.setAttribute('href', visible[index + 1].u + search);
        } else if (link) {
            // Built node by node rather than copied as markup: the step is two words and
            // an arrow, and nothing here should ever be able to carry more than that.
            var span = document.createElement('span');
            span.className = 'nav-step nav-next is-disabled';
            span.setAttribute('data-nav-next-disabled', '');
            span.setAttribute('aria-disabled', 'true');
            span.appendChild(document.createTextNode('Next '));
            var arrow = document.createElement('span');
            arrow.setAttribute('aria-hidden', 'true');
            arrow.textContent = '\u2192';
            span.appendChild(arrow);
            link.replaceWith(span);
        }
    }).catch(function () {});
};

document.addEventListener('keydown', function (event) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    var t = event.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
    var nav = document.querySelector('[data-person-nav]');
    if (!nav) return;
    if (event.key === 'ArrowLeft') {
        var back = nav.querySelector('[data-nav-back]');
        if (back) { event.preventDefault(); window.location.href = back.getAttribute('href'); }
    } else if (event.key === 'ArrowRight') {
        var next = nav.querySelector('a[data-nav-next]');
        if (next) { event.preventDefault(); window.location.href = next.getAttribute('href'); }
    }
});

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { JIIT.personNav(document); });
} else {
    JIIT.personNav(document);
}

// A profile opened from the list carries the list's filter with it, so Back lands on
// the same filtered list and Next follows the same order.
(function () {
    // The list is not in the DOM when this file runs, so the check happens per click.
    document.addEventListener('click', function (event) {
        var link = event.target.closest ? event.target.closest('#list a.person-link, #list a.row-more') : null;
        if (!link) return;
        var query = JIIT.listQuery ? JIIT.listQuery() : window.location.search;
        link.setAttribute('href', link.href.split('?')[0] + query);
    });
})();
