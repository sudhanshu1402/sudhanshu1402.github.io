// https://github.com/sudhanshu1402/multi-region-mongo-patterns/blob/101c0784055d533525b6af178fb10d005e89e011/src/residency.ts · MIT, see NOTICE.txt
export const REGIONS = [
    'EU',
    'USA',
    'KSA'
];
export const asRegion = (value)=>REGIONS.includes(value) ? value : null;
export const checkUserResidency = (tenant, userRegion)=>{
    if (!tenant) {
        return {
            ok: false,
            status: 404,
            error: 'tenant not found'
        };
    }
    if (userRegion !== tenant.region) {
        return {
            ok: false,
            status: 409,
            error: `data residency violation: user region '${String(userRegion)}' does not match tenant region '${tenant.region}'`
        };
    }
    return {
        ok: true
    };
};
