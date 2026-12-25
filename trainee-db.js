import { db, auth, DB } from './database.js';
export { db, auth };

export const TraineeDB = {
    async init() { return DB.init(); },
    async insert(storeName, data) { return DB.insert(storeName, data); },
    async update(storeName, data) { return DB.update(storeName, data); },
    async get(storeName, id, force = false) { return DB.get(storeName, id, force); },
    async getAll(storeName) { return DB.getAll(storeName); },
    async getRecordsByDate(storeName, date, dateField = 'task_date') { return DB.getRecordsByDate(storeName, date, dateField); },
    async queryWhereIn(storeName, field, values) { return DB.queryWhereIn(storeName, field, values); },
    async delete(storeName, id) { return DB.delete(storeName, id); },
    async bulkDelete(storeName, idsArray) { return DB.bulkDelete(storeName, idsArray); },
    async filter(storeName, predicate) { return DB.filter(storeName, predicate); },
    async find(storeName, predicate) { return DB.find(storeName, predicate); },
    async bulkInsert(storeName, dataArray) { return DB.bulkInsert(storeName, dataArray); },
    async refresh(collectionName) { return DB.refresh(collectionName); },
    async refreshAll() { return DB.refreshAll(); },
    async clearCache() {
        for (const c of ['trainees', 'trainee_birthdays', 'trainee_offjob_courses', 'trainee_offjob_sessions', 'trainee_offjob_enrollments']) {
            await DB.invalidate(c);
        }
        return true;
    },
    async invalidate(collectionName) { return DB.invalidate(collectionName); },
    async cacheInfo() { return DB.cacheInfo(); }
};
window.TraineeDB = TraineeDB;
