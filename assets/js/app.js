(function () {
    var rows = Array.prototype.slice.call(document.querySelectorAll('.row'));
    var search = document.getElementById('search');
    var chips = Array.prototype.slice.call(document.querySelectorAll('.chip'));
    var shown = document.getElementById('shown');
    var empty = document.getElementById('empty');
    var query = '';
    var branch = '';

    function apply() {
        var count = 0;
        rows.forEach(function (row) {
            var text = row.getAttribute('data-search') || '';
            var rowBranch = row.getAttribute('data-branch') || '';
            var matchesQuery = !query || text.indexOf(query) !== -1;
            var matchesBranch = !branch || (branch === '__none' ? rowBranch === '' : rowBranch === branch);
            var visible = matchesQuery && matchesBranch;
            row.hidden = !visible;
            if (visible) count++;
        });
        if (shown) shown.textContent = String(count);
        if (empty) empty.hidden = count > 0;
    }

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

    // A filtered view is shareable: ?branch=Information%20Technology&q=noida
    (function () {
        var params = new URLSearchParams(window.location.search);
        var wantedBranch = params.get('branch');
        var wantedQuery = params.get('q');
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
        if (wantedQuery || wantedBranch !== null) apply();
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
