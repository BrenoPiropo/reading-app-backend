import { Body, Controller, Delete, ForbiddenException, Get, Param, ParseIntPipe, Patch, Request } from '@nestjs/common';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { ProfileVisibilityDto } from '../common/dto/visibility.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private assertSelf(requestUserId: number, requestedId: number): void {
    if (requestUserId !== requestedId) throw new ForbiddenException('Você não pode acessar outra conta.');
  }

  @Get(':id')
  findOne(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    this.assertSelf(req.user.id, id);
    return this.usersService.findOne(id);
  }

  @Patch('me/privacy')
  setPrivacy(@Request() req: any, @Body() dto: ProfileVisibilityDto) {
    return this.usersService.setPrivacy(req.user.id, dto.publicProfile);
  }

  @Patch(':id')
  update(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto) {
    this.assertSelf(req.user.id, id);
    return this.usersService.update(id, dto);
  }

  @Delete(':id')
  remove(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    this.assertSelf(req.user.id, id);
    return this.usersService.remove(id);
  }
}
