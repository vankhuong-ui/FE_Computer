/**
 * vn-admin-divisions.js - Complete 63-Province / District / Ward Dataset & Smart Address Parser/Matcher
 * Uses local static dataset (./assets/data/vn-divisions.json) for instant, 100% reliable zero-CORS loading.
 */

const PRIORITY_PROVINCES = [
    'Thành phố Hà Nội',
    'Thành phố Hồ Chí Minh',
    'Thành phố Đà Nẵng',
    'Thành phố Hải Phòng',
    'Thành phố Cần Thơ'
];

const VI_COLLATOR = new Intl.Collator('vi', { sensitivity: 'base' });

let divisionsMemoryCache = null;
let divisionsPromise = null;

/**
 * Strips Vietnamese accents and normalizes spacing/punctuation for fuzzy comparison.
 */
export function stripVietnameseTones(input) {
    return String(input || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Strips administrative prefixes (Thành phố, Tỉnh, Quận, Huyện, Phường, Xã...)
 * while preserving numeric identifiers like "Quận 10" -> "10" alongside typed matching.
 */
export function normalizeDivisionKey(name) {
    const raw = stripVietnameseTones(name);
    if (!raw) return '';
    const stripped = raw
        .replace(/^(thanh pho truc thuoc trung uong|thanh pho|tinh|tp|quan|huyen|thi xa|tx|phuong|xa|thi tran|tt)\s+/i, '')
        .trim();
    return stripped || raw;
}

function sortDivisions(rawList) {
    if (!Array.isArray(rawList)) return [];
    const priorityIndex = new Map(PRIORITY_PROVINCES.map((name, idx) => [normalizeDivisionKey(name), idx]));

    return [...rawList]
        .map(prov => ({
            name: String(prov.n || prov.name || '').trim(),
            key: normalizeDivisionKey(prov.n || prov.name),
            districts: (prov.d || prov.districts || []).map(dist => ({
                name: String(dist.n || dist.name || '').trim(),
                key: normalizeDivisionKey(dist.n || dist.name),
                wards: (dist.w || dist.wards || []).map(w => {
                    const wName = typeof w === 'string' ? w.trim() : String(w?.n || w?.name || '').trim();
                    return {
                        name: wName,
                        key: normalizeDivisionKey(wName)
                    };
                }).filter(w => w.name)
            })).filter(d => d.name)
        }))
        .filter(p => p.name)
        .sort((a, b) => {
            const pA = priorityIndex.has(a.key) ? priorityIndex.get(a.key) : 999;
            const pB = priorityIndex.has(b.key) ? priorityIndex.get(b.key) : 999;
            if (pA !== pB) return pA - pB;
            return VI_COLLATOR.compare(a.name, b.name);
        });
}

/**
 * Loads the complete 63-province tree (cached in memory after first load).
 */
export async function loadVietnamDivisions() {
    if (divisionsMemoryCache) return divisionsMemoryCache;
    if (divisionsPromise) return divisionsPromise;

    divisionsPromise = (async () => {
        // Node.js test environment support
        if (typeof window === 'undefined') {
            const fs = await import('node:fs/promises');
            const urlMod = await import('node:url');
            const jsonUrl = new URL('../data/vn-divisions.json', import.meta.url);
            const rawText = await fs.readFile(urlMod.fileURLToPath(jsonUrl), 'utf8');
            divisionsMemoryCache = sortDivisions(JSON.parse(rawText));
            return divisionsMemoryCache;
        }

        const jsonUrl = new URL('../data/vn-divisions.json', import.meta.url).href;
        const response = await fetch(jsonUrl, { cache: 'force-cache' });
        if (!response.ok) {
            throw new Error(`Không tải được danh mục Tỉnh/Thành (${response.status})`);
        }
        const parsed = await response.json();
        divisionsMemoryCache = sortDivisions(parsed);
        return divisionsMemoryCache;
    })().catch((err) => {
        divisionsPromise = null;
        throw err;
    });

    return divisionsPromise;
}

function isLooseMatch(candidateKey, targetKey, fullTargetName = '', fullCandidate = '') {
    if (!candidateKey || !targetKey) return false;
    if (candidateKey === targetKey) return true;

    // Numeric divisions ("1", "3", "10") must match exact number AND compatible prefix if present
    if (/^\d+$/.test(targetKey) || /^\d+$/.test(candidateKey)) {
        if (candidateKey !== targetKey) return false;
        const candRaw = stripVietnameseTones(fullCandidate);
        const targRaw = stripVietnameseTones(fullTargetName);
        if (candRaw.startsWith('quan ') && !targRaw.startsWith('quan ')) return false;
        if (candRaw.startsWith('phuong ') && !targRaw.startsWith('phuong ')) return false;
        return true;
    }

    // Handle common aliases like TP.HCM / Sài Gòn / Thừa Thiên Huế / Bà Rịa - Vũng Tàu
    if ((candidateKey === 'hcm' || candidateKey === 'sai gon' || candidateKey === 'tphcm') && targetKey === 'ho chi minh') {
        return true;
    }
    if (candidateKey === 'hue' && targetKey.includes('hue')) {
        return true;
    }
    if (candidateKey.length >= 4 && targetKey.length >= 4) {
        return targetKey.includes(candidateKey) || candidateKey.includes(targetKey);
    }
    return false;
}

export function findProvince(divisions, query) {
    const key = normalizeDivisionKey(query);
    if (!key || !Array.isArray(divisions)) return null;
    return divisions.find(p => p.key === key)
        || divisions.find(p => isLooseMatch(key, p.key, p.name, query))
        || null;
}

export function findDistrict(provinceObj, query) {
    const key = normalizeDivisionKey(query);
    if (!key || !provinceObj?.districts) return null;
    return provinceObj.districts.find(d => d.key === key && (!/^\d+$/.test(key) || isLooseMatch(key, d.key, d.name, query)))
        || provinceObj.districts.find(d => isLooseMatch(key, d.key, d.name, query))
        || null;
}

export function findWard(districtObj, query) {
    const key = normalizeDivisionKey(query);
    if (!key || !districtObj?.wards) return null;
    return districtObj.wards.find(w => w.key === key && (!/^\d+$/.test(key) || isLooseMatch(key, w.key, w.name, query)))
        || districtObj.wards.find(w => isLooseMatch(key, w.key, w.name, query))
        || null;
}

/**
 * Composes a clean, standardized Vietnamese delivery address string without duplicate trailing segments.
 */
export function composeFullVietnamAddress({ streetDetail = '', ward = '', district = '', province = '' } = {}) {
    const cleanStreet = String(streetDetail || '').replace(/\s+/g, ' ').replace(/^[,\s]+|[,\s]+$/g, '');
    const adminParts = [ward, district, province].map(s => String(s || '').trim()).filter(Boolean);

    if (!cleanStreet) {
        return adminParts.join(', ');
    }
    if (!adminParts.length) {
        return cleanStreet;
    }

    // Strip trailing administrative parts if user accidentally typed them in streetDetail
    const streetSegments = cleanStreet.split(',').map(s => s.trim()).filter(Boolean);
    const adminKeys = new Set(adminParts.map(normalizeDivisionKey).filter(Boolean));
    while (streetSegments.length > 1) {
        const tailKey = normalizeDivisionKey(streetSegments[streetSegments.length - 1]);
        if (tailKey && adminKeys.has(tailKey)) {
            streetSegments.pop();
        } else {
            break;
        }
    }

    return [...streetSegments, ...adminParts].join(', ');
}

/**
 * Splits a saved full address string (right-to-left) back into { province, district, ward, streetDetail }
 * so editing an existing address cleanly populates the 3 dropdowns + detail input.
 */
export function parseExistingVietnamAddress(fullAddress, divisions = []) {
    const raw = String(fullAddress || '').trim();
    if (!raw) {
        return { province: '', district: '', ward: '', streetDetail: '' };
    }

    const segments = raw
        .split(',')
        .map(s => s.trim())
        .filter(s => s && !/^(việt nam|vietnam|vn)$/i.test(s));

    if (!segments.length || !Array.isArray(divisions) || !divisions.length) {
        return { province: '', district: '', ward: '', streetDetail: raw };
    }

    let matchedProv = null;
    let matchedDist = null;
    let matchedWard = null;

    // 1. Match province from rightmost segment (or 2nd from right if postcode present)
    for (let i = segments.length - 1; i >= Math.max(0, segments.length - 2); i--) {
        const prov = findProvince(divisions, segments[i]);
        if (prov) {
            matchedProv = prov;
            segments.splice(i, 1);
            break;
        }
    }

    // 2. Match district from new rightmost segment
    if (matchedProv && segments.length > 0) {
        for (let i = segments.length - 1; i >= Math.max(0, segments.length - 2); i--) {
            const dist = findDistrict(matchedProv, segments[i]);
            if (dist) {
                matchedDist = dist;
                segments.splice(i, 1);
                break;
            }
        }
    }

    // 3. Match ward from new rightmost segment (or infer both district + ward if district was omitted)
    if (matchedDist && segments.length > 0) {
        const ward = findWard(matchedDist, segments[segments.length - 1]);
        if (ward) {
            matchedWard = ward;
            segments.pop();
        }
    } else if (matchedProv && !matchedDist && segments.length > 0) {
        const candidateWardSeg = segments[segments.length - 1];
        for (const dist of matchedProv.districts) {
            const ward = findWard(dist, candidateWardSeg);
            if (ward) {
                matchedDist = dist;
                matchedWard = ward;
                segments.pop();
                break;
            }
        }
    }

    return {
        province: matchedProv?.name || '',
        district: matchedDist?.name || '',
        ward: matchedWard?.name || '',
        streetDetail: segments.join(', ')
    };
}

/**
 * Matches reverse-geocode or map-search properties (Photon / BigDataCloud)
 * to exact { province, district, ward, suggestedStreet }.
 */
export function matchGeocodeToDivisions(hints = {}, divisions = []) {
    const result = {
        province: '',
        district: '',
        ward: '',
        suggestedStreet: ''
    };

    const streetLine = [hints.housenumber, hints.street]
        .map(s => String(s || '').trim())
        .filter(Boolean)
        .join(' ');
    const placeName = String(hints.name || '').trim();
    if (streetLine && placeName && !stripVietnameseTones(streetLine).includes(stripVietnameseTones(placeName)) && hints.type !== 'street') {
        result.suggestedStreet = `${placeName}, ${streetLine}`;
    } else {
        result.suggestedStreet = streetLine || (hints.type !== 'city' && hints.type !== 'district' ? placeName : '');
    }

    if (!Array.isArray(divisions) || !divisions.length) {
        return result;
    }

    const provinceCandidates = [
        hints.state,
        hints.province,
        hints.city,
        hints.county,
        ...(Array.isArray(hints.adminNames) ? hints.adminNames : [])
    ].filter(Boolean);

    let matchedProv = null;
    for (const cand of provinceCandidates) {
        matchedProv = findProvince(divisions, cand);
        if (matchedProv) break;
    }

    if (!matchedProv) {
        return result;
    }
    result.province = matchedProv.name;

    const subCandidates = [
        hints.district,
        hints.suburb,
        hints.city,
        hints.county,
        hints.ward,
        hints.quarter,
        hints.locality,
        ...(Array.isArray(hints.adminNames) ? hints.adminNames : [])
    ]
        .map(s => String(s || '').trim())
        .filter(s => s && normalizeDivisionKey(s) !== matchedProv.key);

    let matchedDist = null;
    for (const cand of subCandidates) {
        matchedDist = findDistrict(matchedProv, cand);
        if (matchedDist) break;
    }

    let matchedWard = null;
    if (matchedDist) {
        for (const cand of subCandidates) {
            if (normalizeDivisionKey(cand) === matchedDist.key) continue;
            matchedWard = findWard(matchedDist, cand);
            if (matchedWard) break;
        }
    } else {
        // Photon in Vietnam sometimes puts Ward directly in `district` without naming the District!
        for (const cand of subCandidates) {
            for (const dist of matchedProv.districts) {
                const w = findWard(dist, cand);
                if (w) {
                    matchedDist = dist;
                    matchedWard = w;
                    break;
                }
            }
            if (matchedDist) break;
        }
    }

    result.district = matchedDist?.name || '';
    result.ward = matchedWard?.name || '';

    // Avoid suggesting a pure ward/district name as streetDetail
    if (result.suggestedStreet) {
        const streetKey = normalizeDivisionKey(result.suggestedStreet);
        if (
            streetKey === matchedProv.key ||
            (matchedDist && streetKey === matchedDist.key) ||
            (matchedWard && streetKey === matchedWard.key)
        ) {
            result.suggestedStreet = '';
        }
    }

    return result;
}
