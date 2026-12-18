import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';
export class ClubDashboard2026081200005 implements MigrationInterface {
  name='ClubDashboard2026081200005';
  async up(q:QueryRunner){
    if(!(await q.hasColumn('clubs','reading_period'))) await q.addColumn('clubs',new TableColumn({name:'reading_period',type:'enum',enum:['WEEKLY','MONTHLY'],default:"'MONTHLY'"}));
    if(!(await q.hasColumn('clubs','reading_authorized'))) await q.addColumn('clubs',new TableColumn({name:'reading_authorized',type:'tinyint',width:1,default:0}));
    await q.query(`UPDATE clubs SET coverUrl='https://images.unsplash.com/photo-1495446815901-a7297e633e8d?w=900' WHERE coverUrl IS NULL OR coverUrl=''`);
    await q.query(`CREATE TABLE IF NOT EXISTS club_messages (id varchar(36) NOT NULL,club_id varchar(36) NOT NULL,user_id int NOT NULL,content text NOT NULL,created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),PRIMARY KEY(id),INDEX IDX_messages_club(club_id),CONSTRAINT FK_messages_club FOREIGN KEY(club_id) REFERENCES clubs(id) ON DELETE CASCADE,CONSTRAINT FK_messages_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB`);
  }
  async down(q:QueryRunner){await q.query('DROP TABLE IF EXISTS club_messages');if(await q.hasColumn('clubs','reading_authorized'))await q.dropColumn('clubs','reading_authorized');if(await q.hasColumn('clubs','reading_period'))await q.dropColumn('clubs','reading_period');}
}
