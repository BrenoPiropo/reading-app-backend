import { MigrationInterface, QueryRunner } from 'typeorm';
export class GamificationSystem2026081200007 implements MigrationInterface {
 name='GamificationSystem2026081200007';
 public async up(q:QueryRunner):Promise<void>{
  await q.query("CREATE TABLE `gamification_profiles` (`id` int NOT NULL AUTO_INCREMENT,`user_id` int NOT NULL,`total_xp` int unsigned NOT NULL DEFAULT 0,`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),`updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),UNIQUE INDEX `UQ_gamification_user` (`user_id`),PRIMARY KEY (`id`),CONSTRAINT `FK_gamification_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE)");
  await q.query("CREATE TABLE `xp_events` (`id` varchar(36) NOT NULL,`user_id` int NOT NULL,`source_key` varchar(190) NOT NULL,`type` varchar(40) NOT NULL,`amount` int unsigned NOT NULL,`metadata` json NULL,`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),UNIQUE INDEX `UQ_xp_source` (`source_key`),INDEX `IDX_xp_user_date` (`user_id`,`created_at`),PRIMARY KEY (`id`),CONSTRAINT `FK_xp_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE)");
  await q.query("CREATE TABLE `mission_progress` (`id` int NOT NULL AUTO_INCREMENT,`user_id` int NOT NULL,`mission_code` varchar(60) NOT NULL,`progress` int unsigned NOT NULL DEFAULT 0,`target` int unsigned NOT NULL,`completed_at` datetime NULL,`updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),UNIQUE INDEX `UQ_mission_user_code` (`user_id`,`mission_code`),PRIMARY KEY (`id`),CONSTRAINT `FK_mission_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE)");
 }
 public async down(q:QueryRunner):Promise<void>{await q.query('DROP TABLE `mission_progress`');await q.query('DROP TABLE `xp_events`');await q.query('DROP TABLE `gamification_profiles`');}
}
